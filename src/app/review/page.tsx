"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import { CandidateReviewEditor } from "@/components/candidates/candidate-review-editor";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useScanQueue } from "@/context/scan-queue-context";
import { prepareCvFilesForUpload } from "@/lib/cv-file-intake";
import { db, getSettings } from "@/lib/db";
import { cn } from "@/lib/utils";

function ReviewWorkspaceInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedIdParam = searchParams.get("id");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { enqueueJobs, jobs, retryJob } = useScanQueue();

  const [preparingUpload, setPreparingUpload] = useState(false);
  const [prepStatusText, setPrepStatusText] = useState("");
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [trackedJobIds, setTrackedJobIds] = useState<string[]>([]);

  const pendingCandidates = useLiveQuery(
    () =>
      db.candidates
        .where("reviewState")
        .equals("Needs Review")
        .reverse()
        .sortBy("scanDate"),
    [],
    []
  );

  const specificCandidate = useLiveQuery(
    async () =>
      selectedIdParam
        ? db.candidates.where("candidateId").equals(selectedIdParam).first()
        : undefined,
    [selectedIdParam]
  );

  const activeCandidate = useMemo(() => {
    if (specificCandidate) return specificCandidate;
    if (pendingCandidates.length > 0) return pendingCandidates[0];
    return undefined;
  }, [pendingCandidates, specificCandidate]);

  const trackedJobs = useMemo(
    () => jobs.filter((j) => trackedJobIds.includes(j.id)),
    [jobs, trackedJobIds]
  );

  // Auto-open the first newly uploaded candidate if no candidate was active
  useEffect(() => {
    if (activeCandidate || trackedJobs.length === 0) return;
    const completed = trackedJobs.find(
      (j) => j.status === "completed" && j.candidateId
    );
    if (completed?.candidateId) {
      router.replace(`/review?id=${completed.candidateId}`);
    }
  }, [activeCandidate, router, trackedJobs]);

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setPreparingUpload(true);
    setPrepStatusText("Validating selected CV file(s)...");
    setUploadWarnings([]);
    setUploadNotice(null);

    try {
      const settings = await getSettings();
      const { items, warnings } = await prepareCvFilesForUpload(fileList, {
        autoEnhance: settings.autoEnhanceScans,
        existingQueueJobs: jobs,
        onProgress: (label) => setPrepStatusText(label),
      });

      if (warnings.length > 0) {
        setUploadWarnings(warnings);
      }

      if (items.length > 0) {
        const created = enqueueJobs(
          items.map((item) => ({
            label: item.fileName,
            sourceType: item.sourceType,
            pages: item.pages,
            preExtractedText: item.preExtractedText,
            perPageTexts: item.perPageTexts,
            pdfDataUrl: item.pdfDataUrl,
            pdfFileName: item.fileName,
            batchLabel: settings.defaultBatchLabel,
          }))
        );
        setTrackedJobIds((prev) => [...created.map((c) => c.id), ...prev]);
        setUploadNotice(
          `Queued ${items.length} CV file(s) for OCR extraction. Ready items appear in the Review Queue automatically.`
        );
      }
    } catch (err) {
      setUploadWarnings([
        err instanceof Error
          ? err.message
          : "Failed to prepare selected CV file(s).",
      ]);
    } finally {
      setPreparingUpload(false);
      setPrepStatusText("");
      e.target.value = "";
    }
  };

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleAfterApproved = () => {
    const remaining = pendingCandidates.filter(
      (c) => c.candidateId !== activeCandidate?.candidateId
    );
    if (remaining.length > 0) {
      router.replace(`/review?id=${remaining[0].candidateId}`);
    } else {
      router.replace("/review");
    }
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={handleFilesSelected}
      />

      {/* Header + Quick Scan & Upload CV Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <ClipboardCheck className="h-6 w-6 text-amber-600 shrink-0" />
            Pending Review
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              ({pendingCandidates.length})
            </span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Inspect OCR extractions side-by-side with the original scanned CV before finalizing.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
          <Button asChild className="w-full sm:w-auto">
            <Link href="/scan">
              <Camera className="h-4 w-4" />
              Quick Scan
            </Link>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={triggerFilePicker}
            disabled={preparingUpload}
            className="w-full sm:w-auto"
          >
            {preparingUpload ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload CV
              </>
            )}
          </Button>
        </div>
      </div>

      {/* File Preparation / Upload Status & Error Feedback */}
      {preparingUpload && (
        <Card className="border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30">
          <CardContent className="p-3.5 flex items-center gap-3 text-xs font-medium text-blue-900 dark:text-blue-200">
            <Loader2 className="h-4 w-4 animate-spin shrink-0 text-blue-600" />
            <span className="min-w-0 truncate">
              {prepStatusText || "Preparing uploaded CV(s)..."}
            </span>
          </CardContent>
        </Card>
      )}

      {uploadNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/50 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {uploadWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            Upload Notice
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {uploadWarnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Live OCR Extraction Progress for Review Queue Uploads */}
      {trackedJobs.length > 0 && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                CV Upload &amp; OCR Processing ({trackedJobs.length})
              </span>
              {trackedJobs.every(
                (j) => j.status === "completed" || j.status === "failed"
              ) && (
                <button
                  type="button"
                  onClick={() => setTrackedJobIds([])}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {trackedJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-950/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold truncate max-w-[70%]">
                      {job.label}
                    </span>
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
                  </div>
                  <Progress value={job.progress} />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="min-w-0 flex-1 truncate">
                      {job.error || job.progressLabel}
                    </span>
                    {job.status === "failed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => retryJob(job.id)}
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </Button>
                    )}
                    {job.candidateId && (
                      <Link
                        href={`/review?id=${job.candidateId}`}
                        className="font-semibold text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Open {job.candidateId}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Horizontal Queue Switcher */}
      {pendingCandidates.length > 0 && (
        <div className="w-full max-w-full min-w-0 flex items-center gap-2.5 overflow-x-auto pb-2">
          {pendingCandidates.map((cand) => {
            const isActive = activeCandidate?.candidateId === cand.candidateId;
            return (
              <Link
                key={cand.candidateId}
                href={`/review?id=${cand.candidateId}`}
                className={cn(
                  "shrink-0 flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition-all",
                  isActive
                    ? "border-blue-600 bg-blue-50/90 text-blue-950 shadow-xs dark:bg-blue-950/60 dark:text-blue-100"
                    : "border-slate-200/90 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                )}
              >
                <AvatarInitials
                  name={cand.fullName}
                  seed={cand.candidateId}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    {cand.candidateId}
                  </div>
                  <div className="truncate max-w-[140px] font-medium text-slate-800 dark:text-slate-200">
                    {cand.fullName}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {activeCandidate ? (
        <CandidateReviewEditor
          candidate={activeCandidate}
          onApproved={handleAfterApproved}
        />
      ) : (
        <Card>
          <CardContent className="py-16 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                All Scanned CVs Reviewed
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                There are no pending CVs in your review queue right now. Upload PDF or image CVs directly here, scan with your camera, or view your candidate directory.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Button asChild>
                <Link href="/scan">
                  <Camera className="h-4 w-4" /> Quick Scan
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={triggerFilePicker}
                disabled={preparingUpload}
              >
                <Upload className="h-4 w-4" /> Upload CV
              </Button>
              <Button asChild variant="secondary">
                <Link href="/candidates">View Directory</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Loading review workspace...
        </div>
      }
    >
      <ReviewWorkspaceInner />
    </Suspense>
  );
}
