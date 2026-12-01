"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Database,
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ReviewStateBadge, StatusBadge } from "@/components/ui/status-badge";
import { db, loadSampleDataset } from "@/lib/db";
import { formatDisplayDate, isSameLocalDay } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  Pending: "#64748b",
  Shortlisted: "#10b981",
  "Interview Scheduled": "#f59e0b",
  Selected: "#2563eb",
  Rejected: "#ef4444",
};

export default function DashboardPage() {
  const candidates = useLiveQuery(
    () => db.candidates.orderBy("scanDate").reverse().toArray(),
    [],
    []
  );
  const scanHistory = useLiveQuery(() => db.scanHistory.toArray(), [], []);
  const [loadingSample, setLoadingSample] = useState(false);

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

    return {
      totalCandidates,
      totalScanned,
      todaysScans,
      shortlisted,
      pendingReviews,
      approvedCount,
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

  const handleLoadSamples = async () => {
    setLoadingSample(true);
    try {
      await loadSampleDataset();
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Recruitment Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Scan physical CVs, review OCR extractions, and export structured Excel spreadsheets offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild>
            <Link href="/scan">
              <Camera className="h-4 w-4" /> Scan Physical CV
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/upload">
              <Upload className="h-4 w-4" /> Upload PDF / Images
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/export">
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </Link>
          </Button>
        </div>
      </div>

      {/* Onboarding Banner when Empty */}
      {candidates.length === 0 && (
        <Card className="border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30">
          <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-semibold text-sm">
                <Sparkles className="h-4 w-4" />
                Ready for Your Recruitment Event
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Start scanning paper CVs with your mobile camera, upload batch PDFs/images, or load 4 sample candidates to explore the analytics and Excel export right away.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLoadSamples}
                disabled={loadingSample}
              >
                <Database className="h-4 w-4" />
                {loadingSample ? "Loading..." : "Load Sample CVs"}
              </Button>
              <Button asChild size="sm">
                <Link href="/scan">Start Scanning</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Candidates
              </span>
              <Users className="h-4 w-4 text-blue-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {stats.totalCandidates}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.approvedCount} finalized
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total CVs Scanned
              </span>
              <ScanLine className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {stats.totalScanned}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Local IndexedDB store
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Today&apos;s Scans
              </span>
              <CalendarCheck className="h-4 w-4 text-sky-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {stats.todaysScans}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Captured today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Shortlisted / Selected
              </span>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {stats.shortlisted}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Top pipeline candidates
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 lg:col-span-1">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Reviews
              </span>
              <ClipboardCheck className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {stats.pendingReviews}
            </p>
            <Link
              href="/review"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 mt-1 hover:underline"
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
            <CardDescription>CVs added over the last 7 days</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrendData}>
                <defs>
                  <linearGradient id="scanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1e40af" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1e40af" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="scans"
                  stroke="#1e40af"
                  strokeWidth={2}
                  fill="url(#scanGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Top Technical Skills</CardTitle>
            <CardDescription>Most frequent skills across candidates</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {topSkillsData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Scan or upload CVs to see skill breakdown
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSkillsData} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="skill"
                    width={92}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Candidate Status</CardTitle>
            <CardDescription>Recruitment pipeline split</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {statusData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No candidate status data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {statusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recently Added Candidates */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Recently Added Candidates</CardTitle>
            <CardDescription>
              Latest scanned and uploaded CVs awaiting review or shortlisted
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/candidates">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recentCandidates.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No candidates stored yet. Use <strong>Scan Physical CV</strong> or{" "}
              <strong>Upload PDF / Images</strong> to begin.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentCandidates.map((cand) => (
                <div
                  key={cand.candidateId}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {cand.candidateId}
                      </span>
                      <Link
                        href={
                          cand.reviewState === "Needs Review"
                            ? `/review?id=${cand.candidateId}`
                            : `/candidates/${cand.candidateId}`
                        }
                        className="font-semibold text-sm text-slate-900 dark:text-white hover:underline truncate"
                      >
                        {cand.fullName}
                      </Link>
                      <StatusBadge status={cand.status} />
                      <ReviewStateBadge state={cand.reviewState} />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {cand.email} • {cand.phone} • Scanned{" "}
                      {formatDisplayDate(cand.scanDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {cand.reviewState === "Needs Review" ? (
                      <Button asChild size="sm" variant="amber">
                        <Link href={`/review?id=${cand.candidateId}`}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Review
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/candidates/${cand.candidateId}`}>
                          View Profile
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

