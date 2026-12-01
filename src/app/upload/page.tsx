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
import { getSettings } from "@/lib/db";
import { processScannedImage } from "@/lib/image-processor";
import { processPdfFile } from "@/lib/pdf-processor";
import { cn, fileToDataUrl, generateLocalId } from "@/lib/utils";
import type { DocumentPage } from "@/types/candidate";

interface StagedUploadItem {
  id: string;
  fileName: string;
  sourceType: "image" | "pdf";
  pages: DocumentPage[];
  preExtractedText?: string;
  pdfDataUrl?: string;
}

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
      const nextStaged: StagedUploadItem[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const lower = file.name.toLowerCase();
        const isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
        const isImage =
          file.type.startsWith("image/") ||
          /\.(png|jpe?g|webp|bmp|gif)$/i.test(lower);

        if (!isPdf && !isImage) {
          setErrorMsg(
            `Skipped "${file.name}" — please upload JPG, PNG, WEBP, or PDF files.`
          );
          continue;
        }

        if (isPdf) {
          setPrepStatus(`Rendering PDF "${file.name}"...`);
          const [pdfRes, pdfDataUrl] = await Promise.all([
            processPdfFile(file, (_pct, lbl) => setPrepStatus(lbl)),
            fileToDataUrl(file),
          ]);
          nextStaged.push({
            id: generateLocalId("upload"),
            fileName: file.name,
            sourceType: "pdf",
            pages: pdfRes.pages,
            preExtractedText: pdfRes.hasSelectableText
              ? pdfRes.extractedText
              : undefined,
            pdfDataUrl,
          });
        } else {
          setPrepStatus(`Preparing image "${file.name}"...`);
          const rawUrl = await fileToDataUrl(file);
          const enhanced = autoEnhance
            ? await processScannedImage({ dataUrl: rawUrl, filter: "enhanced" })
            : { dataUrl: rawUrl, width: 1200, height: 1600 };

          nextStaged.push({
            id: generateLocalId("upload"),
            fileName: file.name,
            sourceType: "image",
            pages: [
              {
                id: generateLocalId("imgpage"),
                pageNumber: 1,
                mimeType: "image/jpeg",
                imageDataUrl: enhanced.dataUrl,
                originalDataUrl: rawUrl,
                width: enhanced.width,
                height: enhanced.height,
                sourceType: "image",
                sourceFileName: file.name,
              },
            ],
          });
        }
      }

      setStagedItems((prev) => [...prev, ...nextStaged]);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Upload CVs (Images &amp; PDFs)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Batch upload gallery photos or multi-page PDF resumes for offline extraction.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            value={batchLabel}
            onChange={(e) => setBatchLabel(e.target.value)}
            placeholder="Event / Batch Label"
            className="w-48 h-9 text-xs"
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
          {/* Dropzone & Controls */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Select Resume Files</CardTitle>
              <CardDescription>
                Supports JPG, PNG, WEBP, and multi-page PDF documents
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
                  "rounded-xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors",
                  dragActive
                    ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30"
                    : "border-slate-300 hover:border-blue-500 dark:border-slate-700"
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
                  <div className="space-y-2">
                    <Loader2 className="h-9 w-9 mx-auto animate-spin text-blue-600" />
                    <p className="text-sm font-medium">{prepStatus}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="h-10 w-10 mx-auto text-blue-600" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Drop CV files here or click to browse
                    </p>
                    <p className="text-xs text-slate-500">
                      Select multiple photos or PDFs for batch recruitment processing
                    </p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" /> Grouping:
                  </span>
                  <button
                    type="button"
                    onClick={() => setBatchMode("separate")}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium cursor-pointer",
                      batchMode === "separate"
                        ? "bg-blue-700 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    )}
                  >
                    Each File = 1 Candidate
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchMode("combined")}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium cursor-pointer",
                      batchMode === "combined"
                        ? "bg-blue-700 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    )}
                  >
                    Combine as 1 Multi-Page CV
                  </button>
                </div>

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
            </CardContent>
          </Card>

          {/* Staged Preview & OCR Queue */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Staged Documents</span>
                  <Badge>{stagedItems.length} files</Badge>
                </CardTitle>
                <CardDescription>
                  Preview, crop, or rotate before running extraction
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {stagedItems.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No files staged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {stagedItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 flex items-center gap-3"
                      >
                        {item.pages[0] ? (
                          <img
                            src={item.pages[0].imageDataUrl}
                            alt={item.fileName}
                            className="h-14 w-11 rounded object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="h-14 w-11 rounded bg-slate-100 flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5 text-slate-400" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                            {item.fileName}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1">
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
                                Text Layer Ready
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
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2"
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

