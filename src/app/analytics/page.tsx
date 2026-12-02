"use client";

import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BarChart3, CheckCircle2, Filter, Layers, Sparkles, Users } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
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
import { db } from "@/lib/db";
import { isSameLocalDay } from "@/lib/utils";
import type { CandidateStatus } from "@/types/candidate";

const STATUS_OPTIONS: CandidateStatus[] = [
  "Pending",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
];

const PALETTE = [
  "#1d4ed8",
  "#2563eb",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
];

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid #e2e8f0",
  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08)",
  fontSize: "12px",
};

export default function AnalyticsPage() {
  const candidates = useLiveQuery(() => db.candidates.toArray(), [], []);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [skillFilter, setSkillFilter] = useState<string>("all");
  const [daysWindow, setDaysWindow] = useState<number>(14);

  const allSkills = useMemo(() => {
    const s = new Set<string>();
    candidates.forEach((c) => c.technicalSkills.forEach((sk) => s.add(sk)));
    return Array.from(s).sort();
  }, [candidates]);

  const filtered = useMemo(() => {
    const cutoff = Date.now() - daysWindow * 86_400_000;
    return candidates.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (
        skillFilter !== "all" &&
        !c.technicalSkills.some(
          (sk) => sk.toLowerCase() === skillFilter.toLowerCase()
        )
      ) {
        return false;
      }
      if (daysWindow < 365) {
        const ts = new Date(c.scanDate).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
      return true;
    });
  }, [candidates, daysWindow, skillFilter, statusFilter]);

  const summaryMetrics = useMemo(() => {
    const uniqueSkills = new Set<string>();
    let ocrSum = 0;
    let approved = 0;
    filtered.forEach((c) => {
      c.technicalSkills.forEach((s) => uniqueSkills.add(s));
      ocrSum += c.ocrConfidence || 0;
      if (c.reviewState === "Approved") approved++;
    });
    return {
      total: filtered.length,
      uniqueSkills: uniqueSkills.size,
      avgOcr: filtered.length ? Math.round(ocrSum / filtered.length) : 0,
      approvalRate: filtered.length
        ? Math.round((approved / filtered.length) * 100)
        : 0,
    };
  }, [filtered]);

  const skillsDistribution = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((c) =>
      c.technicalSkills.forEach((s) => map.set(s, (map.get(s) || 0) + 1))
    );
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const educationDistribution = useMemo(() => {
    const buckets: Record<string, number> = {
      "Bachelor's": 0,
      "Master's / MBA": 0,
      "Ph.D.": 0,
      "Diploma / Other": 0,
      "Not Found": 0,
    };
    filtered.forEach((c) => {
      const e = c.education.toLowerCase();
      if (!e || e === "not found") buckets["Not Found"]++;
      else if (/ph\.?d|doctor/i.test(e)) buckets["Ph.D."]++;
      else if (/m\.?sc|m\.?tech|master|mba/i.test(e)) buckets["Master's / MBA"]++;
      else if (/b\.?sc|b\.?tech|bachelor|bba|b\.?a\b/i.test(e))
        buckets["Bachelor's"]++;
      else buckets["Diploma / Other"]++;
    });
    return Object.entries(buckets)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }));
  }, [filtered]);

  const experienceDistribution = useMemo(() => {
    const buckets = [
      { range: "0–1 yrs", count: 0 },
      { range: "1–3 yrs", count: 0 },
      { range: "3–5 yrs", count: 0 },
      { range: "5+ yrs", count: 0 },
      { range: "Unspecified", count: 0 },
    ];
    filtered.forEach((c) => {
      if (c.experienceYears === undefined) {
        buckets[4].count++;
      } else if (c.experienceYears <= 1) {
        buckets[0].count++;
      } else if (c.experienceYears <= 3) {
        buckets[1].count++;
      } else if (c.experienceYears <= 5) {
        buckets[2].count++;
      } else {
        buckets[3].count++;
      }
    });
    return buckets;
  }, [filtered]);

  const statusDistribution = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((c) => map.set(c.status, (map.get(c.status) || 0) + 1));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filtered]);

  const dailyStats = useMemo(() => {
    const countDays = Math.min(daysWindow, 14);
    const arr: { label: string; scans: number }[] = [];
    for (let i = countDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      arr.push({
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        scans: filtered.filter((c) => isSameLocalDay(c.scanDate, d)).length,
      });
    }
    return arr;
  }, [daysWindow, filtered]);

  return (
    <div className="space-y-6">
      {/* Header + Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <BarChart3 className="h-6 w-6 text-blue-600" />
            Talent &amp; Pipeline Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Interactive breakdown across {filtered.length} matching candidate profile(s)
          </p>
        </div>

        <Card className="p-2.5 grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 rounded-xl w-full lg:w-auto">
          <span className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500">
            <Filter className="h-3.5 w-3.5" /> Filters
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter analytics by status"
            className="h-9 sm:h-8 w-full sm:w-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            aria-label="Filter analytics by skill"
            className="h-9 sm:h-8 w-full sm:w-auto sm:max-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium"
          >
            <option value="all">All Skills</option>
            {allSkills.map((sk) => (
              <option key={sk} value={sk}>
                {sk}
              </option>
            ))}
          </select>

          <select
            value={daysWindow}
            onChange={(e) => setDaysWindow(Number(e.target.value))}
            aria-label="Filter analytics by date window"
            className="h-9 sm:h-8 w-full sm:w-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={3650}>All Time</option>
          </select>

          {(statusFilter !== "all" || skillFilter !== "all") && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={() => {
                setStatusFilter("all");
                setSkillFilter("all");
              }}
            >
              Reset
            </Button>
          )}
        </Card>
      </div>

      {/* Quick Analytics Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">Filtered Candidates</p>
              <p className="text-xl font-bold tabular-nums">{summaryMetrics.total}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center shrink-0">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">Distinct Tech Skills</p>
              <p className="text-xl font-bold tabular-nums">{summaryMetrics.uniqueSkills}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">Avg OCR Confidence</p>
              <p className="text-xl font-bold tabular-nums">{summaryMetrics.avgOcr}%</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">Review Approval Rate</p>
              <p className="text-xl font-bold tabular-nums">{summaryMetrics.approvalRate}%</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Total Candidates by Technical Skills</CardTitle>
            <CardDescription>Top 12 skills matched from scanned CVs</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {skillsDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No skill data for current filter
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillsDistribution}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#94a3b8"
                    strokeOpacity={0.22}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={55}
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
                  <Bar
                    dataKey="count"
                    name="Candidates"
                    fill="#1d4ed8"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Education Distribution</CardTitle>
            <CardDescription>Academic degree levels across candidates</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {educationDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No education data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={educationDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {educationDistribution.map((_, idx) => (
                      <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Experience Distribution</CardTitle>
            <CardDescription>Estimated years of experience</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={experienceDistribution}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#94a3b8"
                  strokeOpacity={0.22}
                  vertical={false}
                />
                <XAxis
                  dataKey="range"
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
                <Bar
                  dataKey="count"
                  name="Candidates"
                  fill="#0ea5e9"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Candidate Status Distribution</CardTitle>
            <CardDescription>Current hiring stage breakdown</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {statusDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No status data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {statusDistribution.map((_, idx) => (
                      <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-12">
          <CardHeader>
            <CardTitle>Daily Scanning Statistics</CardTitle>
            <CardDescription>Daily CV throughput over the selected window</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyStats}>
                <defs>
                  <linearGradient id="dailyArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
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
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fill="url(#dailyArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
