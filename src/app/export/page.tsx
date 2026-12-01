"use client";

import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { db } from "@/lib/db";
import {
  candidateToExportRow,
  downloadCandidatesCsv,
  downloadCandidatesXlsx,
  EXCEL_HEADERS,
} from "@/lib/excel-export";
import type { CandidateStatus } from "@/types/candidate";

type ExportScope = "all" | "filtered" | "selected";

const STATUS_OPTIONS: CandidateStatus[] = [
  "Pending",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
];

export default function ExcelExportPage() {
  const candidates = useLiveQuery(
    () => db.candidates.orderBy("candidateId").toArray(),
    [],
    []
  );

  const [scope, setScope] = useState<ExportScope>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [reviewFilter, setReviewFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [exportedMsg, setExportedMsg] = useState<string | null>(null);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (reviewFilter !== "all" && c.reviewState !== reviewFilter) return false;
      if (q) {
        const hay = `${c.candidateId} ${c.fullName} ${c.email} ${c.technicalSkills.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [candidates, reviewFilter, searchQuery, statusFilter]);

  const exportList = useMemo(() => {
    if (scope === "all") return candidates;
    if (scope === "filtered") return filteredCandidates;
    return candidates.filter((c) => selectedIds.has(c.candidateId));
  }, [candidates, filteredCandidates, scope, selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadXlsx = async () => {
    if (exportList.length === 0) return;
    setExporting(true);
    setExportedMsg(null);
    try {
      await downloadCandidatesXlsx(exportList, `cv-scanner-${scope}`);
      setExportedMsg(
        `Downloaded formatted Excel (.xlsx) with ${exportList.length} candidate row(s).`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadCsv = () => {
    if (exportList.length === 0) return;
    downloadCandidatesCsv(exportList, `cv-scanner-${scope}`);
    setExportedMsg(
      `Downloaded CSV file with ${exportList.length} candidate row(s).`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
            Excel &amp; CSV Export Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Generate professionally formatted .xlsx spreadsheets offline with frozen headers, auto-filters, serial numbers, and status styling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={exportList.length === 0}
            onClick={handleDownloadCsv}
          >
            <FileText className="h-4 w-4" /> Export CSV
          </Button>
          <Button
            type="button"
            variant="success"
            disabled={exportList.length === 0 || exporting}
            onClick={handleDownloadXlsx}
          >
            <Download className="h-4 w-4" />
            {exporting
              ? "Generating .xlsx..."
              : `Download Excel (${exportList.length})`}
          </Button>
        </div>
      </div>

      {exportedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/50 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {exportedMsg}
        </div>
      )}

      {/* Export Scope & Filter Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card
          onClick={() => setScope("all")}
          className={`cursor-pointer transition-all ${
            scope === "all"
              ? "ring-2 ring-blue-600 border-blue-600"
              : "hover:border-slate-300"
          }`}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              All Candidates
              <Badge>{candidates.length}</Badge>
            </CardTitle>
            <CardDescription>
              Export every stored candidate record in sequential ID order.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card
          onClick={() => setScope("filtered")}
          className={`cursor-pointer transition-all ${
            scope === "filtered"
              ? "ring-2 ring-blue-600 border-blue-600"
              : "hover:border-slate-300"
          }`}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              Filtered Candidates
              <Badge variant="secondary">{filteredCandidates.length}</Badge>
            </CardTitle>
            <CardDescription>
              Export only candidates matching status, review state, or search filters.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card
          onClick={() => setScope("selected")}
          className={`cursor-pointer transition-all ${
            scope === "selected"
              ? "ring-2 ring-blue-600 border-blue-600"
              : "hover:border-slate-300"
          }`}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              Selected Candidates
              <Badge variant="warning">{selectedIds.size}</Badge>
            </CardTitle>
            <CardDescription>
              Hand-pick specific rows from the preview table below to export.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      {/* Filter Bar for Filtered / Selection View */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter candidates by name, ID, email, or skill..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setScope("filtered");
                }}
                aria-label="Filter export by candidate status"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Statuses</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={reviewFilter}
                onChange={(e) => {
                  setReviewFilter(e.target.value);
                  setScope("filtered");
                }}
                aria-label="Filter export by review state"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Review States</option>
                <option value="Approved">Approved Only</option>
                <option value="Needs Review">Needs Review Only</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Spreadsheet columns ({EXCEL_HEADERS.length}): Bold header, frozen top row, Excel auto-filter enabled, auto column widths.
            </span>
            {scope === "selected" && candidates.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      new Set(filteredCandidates.map((c) => c.candidateId))
                    )
                  }
                  className="text-blue-700 hover:underline cursor-pointer"
                >
                  Select all visible
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-slate-600 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              </div>
            )}
          </div>

          {candidates.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No candidate records found to export. Scan or upload CVs first.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-blue-900 text-white">
                  <tr>
                    <th className="p-2.5 w-8">
                      <span className="sr-only">Select</span>
                    </th>
                    {EXCEL_HEADERS.slice(0, 9).map((h) => (
                      <th key={h} className="p-2.5 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                    <th className="p-2.5 font-semibold whitespace-nowrap">
                      Candidate Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(scope === "filtered" ? filteredCandidates : candidates).map(
                    (cand, idx) => {
                      const row = candidateToExportRow(cand, idx + 1);
                      const checked = selectedIds.has(cand.candidateId);
                      return (
                        <tr
                          key={cand.candidateId}
                          onClick={() => {
                            if (scope === "selected") toggleSelect(cand.candidateId);
                          }}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                            scope === "selected" ? "cursor-pointer" : ""
                          }`}
                        >
                          <td className="p-2.5">
                            <input
                              type="checkbox"
                              checked={
                                scope === "selected"
                                  ? checked
                                  : exportList.some(
                                      (e) => e.candidateId === cand.candidateId
                                    )
                              }
                              onChange={() => {
                                setScope("selected");
                                toggleSelect(cand.candidateId);
                              }}
                              aria-label={`Include ${cand.fullName}`}
                            />
                          </td>
                          <td className="p-2.5 text-center font-mono">
                            {row["Serial Number"]}
                          </td>
                          <td className="p-2.5 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                            {row["Candidate ID"]}
                          </td>
                          <td className="p-2.5 font-medium whitespace-nowrap">
                            {row["Full Name"]}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">{row.Email}</td>
                          <td className="p-2.5 whitespace-nowrap">
                            {row["Phone Number"]}
                          </td>
                          <td className="p-2.5 max-w-[200px] truncate">
                            {row["Technical Skills"]}
                          </td>
                          <td className="p-2.5 max-w-[160px] truncate">
                            {row["Soft Skills"]}
                          </td>
                          <td className="p-2.5 max-w-[160px] truncate">
                            {row.Education}
                          </td>
                          <td className="p-2.5 max-w-[160px] truncate">
                            {row.University}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <StatusBadge status={cand.status} />
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

