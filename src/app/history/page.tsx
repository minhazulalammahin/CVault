"use client";

import React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Camera,
  CheckCircle2,
  FileText,
  History,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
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
import { Progress } from "@/components/ui/progress";
import { useScanQueue } from "@/context/scan-queue-context";
import { db } from "@/lib/db";
import { formatDisplayDateTime } from "@/lib/utils";

export default function ScanHistoryPage() {
  const { jobs, clearCompletedJobs, retryJob } = useScanQueue();
  const history = useLiveQuery(
    () => db.scanHistory.orderBy("createdAt").reverse().toArray(),
    [],
    []
  );

  const clearHistory = async () => {
    await db.scanHistory.clear();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <History className="h-6 w-6 text-blue-600" />
            Scan History &amp; OCR Queue
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Monitor active batch OCR processing jobs and review historical scan logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {jobs.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearCompletedJobs}>
              Clear Finished Queue
            </Button>
          )}
          {history.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearHistory}>
              <Trash2 className="h-3.5 w-3.5" /> Clear Logs
            </Button>
          )}
        </div>
      </div>

      {/* Live Session Queue */}
      {jobs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Session OCR Jobs</CardTitle>
            <CardDescription>
              Background queue keeps UI responsive across large 200+ CV batches
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 bg-slate-50/40 dark:bg-slate-950/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-sm truncate">
                      {job.label}
                    </span>
                    <Badge variant="secondary" className="shrink-0">
                      {job.pages.length}p
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        job.status === "completed"
                          ? "success"
                          : job.status === "failed"
                            ? "destructive"
                            : "default"
                      }
                    >
                      {job.status}
                    </Badge>
                    {job.status === "failed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => retryJob(job.id)}
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </Button>
                    )}
                    {job.candidateId && (
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/review?id=${job.candidateId}`}>
                          Review {job.candidateId}
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
                <Progress value={job.progress} />
                <p className="text-xs text-slate-500">
                  {job.error || job.progressLabel}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Persistent IndexedDB Scan History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Persistent Scan Logs</CardTitle>
          <CardDescription>
            {history.length} recorded CV scan operations stored locally
          </CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-500 space-y-3">
              <p>No scan history recorded yet.</p>
              <Button asChild size="sm">
                <Link href="/scan">
                  <Camera className="h-4 w-4" /> Scan First CV
                </Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm text-left">
                <thead className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <tr>
                    <th className="py-3 pl-3 pr-4">Candidate / File</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Pages</th>
                    <th className="py-3 px-4">OCR Conf.</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Scanned At</th>
                    <th className="py-3 pl-4 pr-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {history.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pl-3 pr-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.candidateName}
                        </div>
                        {item.candidateId && (
                          <div className="font-mono text-xs text-blue-700 dark:text-blue-400">
                            {item.candidateId}
                          </div>
                        )}
                        {item.errorMessage && (
                          <div className="text-xs text-red-600 mt-0.5">
                            {item.errorMessage}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 text-xs capitalize text-slate-600 dark:text-slate-300">
                          {item.sourceType === "camera" ? (
                            <Camera className="h-3.5 w-3.5 text-blue-600" />
                          ) : item.sourceType === "pdf" ? (
                            <FileText className="h-3.5 w-3.5 text-indigo-600" />
                          ) : (
                            <ImageIcon className="h-3.5 w-3.5 text-sky-600" />
                          )}
                          {item.sourceType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums">
                        {item.pageCount}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                        {item.ocrConfidence > 0 ? `${item.ocrConfidence}%` : "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            item.status === "Approved"
                              ? "success"
                              : item.status === "Failed"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                        {formatDisplayDateTime(item.createdAt)}
                      </td>
                      <td className="py-3.5 pl-4 pr-3 text-right">
                        {item.candidateId && (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/candidates/${item.candidateId}`}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Open
                            </Link>
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
