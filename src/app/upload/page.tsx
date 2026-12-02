"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crop,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { DocumentCropper } from "@/components/scanner/document-cropper";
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
import { Progress } from "@/components/ui/progress";
import { useScanQueue } from "@/context/scan-queue-context";
import {
  prepareCvFilesForUpload,
  type PreparedCvUploadItem,
} from "@/lib/cv-file-intake";
import { getSettings } from "@/lib/db";
import { cn } from "@/lib/utils";
import type { DocumentPage } from "@/types/candidate";

type StagedUploadItem = PreparedCvUploadItem;

export default function UploadCVPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { enqueueJobs, jobs } = useScanQueue();

  const [dragActive, setDragActive] = useState(false);
  const [stagedItems, setStagedItems] = useState<StagedUploadItem[]>([]);
  const [batchMode, setBatchMode] = useState<"separate" | "combined">(
    "separate"
  );
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [batchLabel, setBatchLabel] = useState("Recruitment Event 2026");
  const [preparing, setPreparing] = useState(false);
  const [prepStatus, setPrepStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingCrop, setEditingCrop] = useState<{
    itemId: string;
    pageId: string;
    dataUrl: string;
  } | null>(null);
  const [submittedJobIds, setSubmittedJobIds] = useState<string[]>([]);

  useEffect(() => {
    getSettings()
      .then((s) => {
        setAutoEnhance(s.autoEnhanceScans);
        setBatchLabel(s.defaultBatchLabel);
      })
      .catch(() => {});
  }, []);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setPreparing(true);
    setErrorMsg(null);

    try {
      const { items, warnings } = await prepareCvFilesForUpload(files, {
        autoEnhance,
        existingQueueJobs: jobs,
        existingFileNames: stagedItems.map((s) => s.fileName),
        onProgress: (lbl) => setPrepStatus(lbl),
      });

      if (warnings.length > 0) {
        setErrorMsg(warnings.join(" "));
      }

      setStagedItems((prev) => [...prev, ...items]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load uploaded file(s)."
      );
    } finally {
      setPreparing(false);
      setPrepStatus("");
    }
  };

  const handleCropApply = (res: {
    dataUrl: string;
    originalDataUrl: string;
    width: number;
    height: number;
  }) => {
    if (!editingCrop) return;
    setStagedItems((prev) =>
      prev.map((item) =>
        item.id === editingCrop.itemId
          ? {
              ...item,
              pages: item.pages.map((p) =>
                p.id === editingCrop.pageId
                  ? {
                      ...p,
                      imageDataUrl: res.dataUrl,
                      originalDataUrl: res.originalDataUrl,
                      width: res.width,
                      height: res.height,
                    }
                  : p
              ),
            }
          : item
      )
    );
    setEditingCrop(null);
  };

  const handleProcessStaged = () => {
    if (stagedItems.length === 0) return;

    if (batchMode === "combined") {
      const combinedPages: DocumentPage[] = stagedItems
        .flatMap((i) => i.pages)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      const combinedText = stagedItems
        .map((i) => i.preExtractedText || "")
        .filter(Boolean)
        .join("\n\n");

      const firstPdf = stagedItems.find((i) => i.sourceType === "pdf");
      const created = enqueueJobs([
        {
          label: stagedItems[0].fileName,
          sourceType: firstPdf ? "pdf" : "image",
          pages: combinedPages,
          preExtractedText:
            combinedText.trim().length > 0 &&
            stagedItems.every((i) => i.preExtractedText)
              ? combinedText
              : undefined,
          pdfDataUrl: firstPdf?.pdfDataUrl,
          pdfFileName: firstPdf?.fileName,
          batchLabel,
        },
      ]);
      setSubmittedJobIds((prev) => [...created.map((c) => c.id), ...prev]);
    } else {
      const created = enqueueJobs(
        stagedItems.map((item) => ({
          label: item.fileName,
          sourceType: item.sourceType,
          pages: item.pages,
          preExtractedText: item.preExtractedText,
          perPageTexts: item.perPageTexts,
          pdfDataUrl: item.pdfDataUrl,
          pdfFileName: item.fileName,
          batchLabel,
        }))
      );
      setSubmittedJobIds((prev) => [...created.map((c) => c.id), ...prev]);
    }

    setStagedItems([]);
  };

  const trackedJobs = jobs.filter((j) => submittedJobIds.includes(j.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Upload className="h-6 w-6 text-blue-600" />
            Upload CVs (Images &amp; PDFs)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Batch upload gallery photos or multi-page PDF resumes for offline extraction and review.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Input
            value={batchLabel}
            onChange={(e) => setBatchLabel(e.target.value)}
            placeholder="Event / Batch Label"
            aria-label="Event or batch label"
            className="w-full sm:w-48 h-9 text-xs"
          />
        </div>
      </div>

      {editingCrop ? (
        <Card>
          <CardContent className="p-4 sm:p-6">
            <DocumentCropper
              sourceDataUrl={editingCrop.dataUrl}
              onCancel={() => setEditingCrop(null)}
              onConfirm={handleCropApply}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Dropzone & Grouping Controls */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Select Resume Files</CardTitle>
              <CardDescription>
                Drag &amp; drop multiple candidate files at once — processed locally without external APIs
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "group rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition-all duration-200",
                  dragActive
                    ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/30 scale-[1.01]"
                    : "border-slate-300/90 hover:border-blue-500 hover:bg-slate-50/70 dark:border-slate-700 dark:hover:bg-slate-800/30"
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                {preparing ? (
                  <div className="space-y-3">
                    <div className="mx-auto h-14 w-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center">
                      <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                    </div>
                    <p className="text-sm font-medium">{prepStatus}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="mx-auto h-14 w-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Upload className="h-7 w-7" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Drop CV files here or click to browse
                      </p>
                      <p className="text-xs text-slate-500">
                        Select 1 or 50+ CVs for non-blocking background extraction
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      {["PDF (Multi-Page)", "JPG", "PNG", "WEBP"].map((fmt) => (
                        <Badge key={fmt} variant="secondary" className="text-[10px]">
                          {fmt}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 p-3.5 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              {/* Grouping Mode Cards */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-blue-600" /> File Grouping Mode
                  </span>
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoEnhance}
                      onChange={(e) => setAutoEnhance(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Auto-enhance images
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setBatchMode("separate")}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-all cursor-pointer",
                      batchMode === "separate"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                    )}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Each File = 1 Candidate
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Best for batch uploading multiple different resumes.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBatchMode("combined")}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-all cursor-pointer",
                      batchMode === "combined"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                    )}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Combine as 1 Multi-Page CV
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Merge multiple photos of one candidate&apos;s resume.
                    </p>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Staged Preview & OCR Queue */}
          <div className="lg:col-span-5 min-w-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Staged Documents</span>
                  <Badge className="tabular-nums">{stagedItems.length} files</Badge>
                </CardTitle>
                <CardDescription>
                  Crop or enhance pages before starting OCR extraction
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {stagedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-7 text-center text-xs text-slate-500">
                    No files staged yet.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {stagedItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center gap-3 bg-slate-50/40 dark:bg-slate-950/30"
                      >
                        {item.pages[0] ? (
                          <img
                            src={item.pages[0].imageDataUrl}
                            alt={item.fileName}
                            className="h-14 w-11 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="h-14 w-11 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5 text-slate-400" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                            {item.fileName}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <Badge variant="secondary" className="text-[10px]">
                              {item.sourceType === "pdf" ? (
                                <>
                                  <FileText className="h-2.5 w-2.5" /> PDF
                                </>
                              ) : (
                                <>
                                  <ImageIcon className="h-2.5 w-2.5" /> Image
                                </>
                              )}
                            </Badge>
                            <span className="text-[11px] text-slate-500">
                              {item.pages.length} page(s)
                            </span>
                            {item.preExtractedText && (
                              <Badge variant="success" className="text-[10px]">
                                Text Layer
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {item.pages[0] && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="Crop / Rotate / Enhance"
                              onClick={() =>
                                setEditingCrop({
                                  itemId: item.id,
                                  pageId: item.pages[0].id,
                                  dataUrl:
                                    item.pages[0].originalDataUrl ||
                                    item.pages[0].imageDataUrl,
                                })
                              }
                            >
                              <Crop className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove ${item.fileName}`}
                            onClick={() =>
                              setStagedItems((prev) =>
                                prev.filter((x) => x.id !== item.id)
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <Button
                  type="button"
                  className="w-full"
                  disabled={stagedItems.length === 0 || preparing}
                  onClick={handleProcessStaged}
                >
                  <Sparkles className="h-4 w-4" />
                  Extract &amp; Queue for Review (
                  {batchMode === "combined" ? 1 : stagedItems.length} Candidate
                  {batchMode === "separate" && stagedItems.length !== 1
                    ? "s"
                    : ""}
                  )
                </Button>
              </CardContent>
            </Card>

            {trackedJobs.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Extraction Queue</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {trackedJobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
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
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">
                          {job.error || job.progressLabel}
                        </span>
                        {job.candidateId && (
                          <Link
                            href={`/review?id=${job.candidateId}`}
                            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-semibold hover:underline shrink-0"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Review {job.candidateId}
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                  {trackedJobs.some((j) => j.status === "completed") && (
                    <Button asChild variant="secondary" size="sm" className="w-full">
                      <Link href="/review">Go to Review Queue</Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
