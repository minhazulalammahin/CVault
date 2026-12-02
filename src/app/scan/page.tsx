"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileImage,
  Flashlight,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Scan,
  Sparkles,
  SwitchCamera,
  Trash2,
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
import { cn, fileToDataUrl, generateLocalId } from "@/lib/utils";
import type { DocumentPage } from "@/types/candidate";

interface QueuedCandidateBatch {
  id: string;
  label: string;
  pages: DocumentPage[];
}

export default function ScanCVPage() {
  const router = useRouter();
  const { enqueueJobs, jobs } = useScanQueue();

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement>(null);

  const [cameraState, setCameraState] = useState<
    "idle" | "requesting" | "active" | "denied" | "unavailable"
  >("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [autoEnhance, setAutoEnhance] = useState(true);

  const [currentPages, setCurrentPages] = useState<DocumentPage[]>([]);
  const [pendingCropUrl, setPendingCropUrl] = useState<string | null>(null);
  const [batchCandidates, setBatchCandidates] = useState<QueuedCandidateBatch[]>(
    []
  );
  const [batchLabel, setBatchLabel] = useState("Recruitment Event 2026");
  const [submittedJobIds, setSubmittedJobIds] = useState<string[]>([]);

  useEffect(() => {
    getSettings()
      .then((s) => {
        setAutoEnhance(s.autoEnhanceScans);
        setBatchLabel(s.defaultBatchLabel);
      })
      .catch(() => {});
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user" = facingMode) => {
      stopCamera();
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState("unavailable");
        setCameraError(
          "Live camera API requires a modern browser over HTTPS (or localhost). Use the Native Camera / Photo button below as an instant fallback."
        );
        return;
      }

      setCameraState("requesting");
      setCameraError(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const track = stream.getVideoTracks()[0];
        const caps =
          track && typeof track.getCapabilities === "function"
            ? (track.getCapabilities() as MediaTrackCapabilities & {
                torch?: boolean;
              })
            : undefined;
        setTorchSupported(Boolean(caps?.torch));
        setCameraState("active");
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraState("denied");
          setCameraError(
            "Camera permission was denied. Allow camera access in your browser site settings, or use the Native Camera / Photo button below."
          );
        } else {
          setCameraState("unavailable");
          setCameraError(
            "No live camera could be started on this device. Use the Native Camera / Photo button below to snap or pick a CV photo."
          );
        }
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    void startCamera("environment");
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleFlipCamera = () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    void startCamera(nextMode);
  };

  const captureFrameFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setPendingCropUrl(dataUrl);
  };

  const handleFallbackPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|bmp)$/i.test(file.name)) {
      setCameraError("Please select a valid image file (JPG, PNG, or WEBP).");
      e.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setCameraError("Selected image exceeds the 25 MB file size limit.");
      e.target.value = "";
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    setPendingCropUrl(dataUrl);
    e.target.value = "";
  };

  const handleQuickAddWithoutCrop = async () => {
    if (!pendingCropUrl) return;
    const processed = autoEnhance
      ? await processScannedImage({
          dataUrl: pendingCropUrl,
          filter: "enhanced",
        })
      : { dataUrl: pendingCropUrl, width: 1200, height: 1600 };

    setCurrentPages((prev) => [
      ...prev,
      {
        id: generateLocalId("page"),
        pageNumber: prev.length + 1,
        mimeType: "image/jpeg",
        imageDataUrl: processed.dataUrl,
        originalDataUrl: pendingCropUrl,
        width: processed.width,
        height: processed.height,
        sourceType: "camera",
      },
    ]);
    setPendingCropUrl(null);
  };

  const handleCropConfirmed = (res: {
    dataUrl: string;
    originalDataUrl: string;
    width: number;
    height: number;
  }) => {
    setCurrentPages((prev) => [
      ...prev,
      {
        id: generateLocalId("page"),
        pageNumber: prev.length + 1,
        mimeType: "image/jpeg",
        imageDataUrl: res.dataUrl,
        originalDataUrl: res.originalDataUrl,
        width: res.width,
        height: res.height,
        sourceType: "camera",
      },
    ]);
    setPendingCropUrl(null);
  };

  const removeCurrentPage = (id: string) => {
    setCurrentPages((prev) =>
      prev
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }))
    );
  };

  const stageCurrentCandidateToBatch = () => {
    if (currentPages.length === 0) return;
    const idx = batchCandidates.length + 1;
    setBatchCandidates((prev) => [
      ...prev,
      {
        id: generateLocalId("batchcand"),
        label: `Scanned Candidate #${idx}`,
        pages: currentPages,
      },
    ]);
    setCurrentPages([]);
  };

  const handleProcessAll = () => {
    const itemsToProcess: QueuedCandidateBatch[] = [...batchCandidates];
    if (currentPages.length > 0) {
      itemsToProcess.push({
        id: generateLocalId("batchcand"),
        label: `Scanned Candidate #${itemsToProcess.length + 1}`,
        pages: currentPages,
      });
    }
    if (itemsToProcess.length === 0) return;

    const created = enqueueJobs(
      itemsToProcess.map((item) => ({
        label: item.label,
        sourceType: "camera" as const,
        pages: item.pages,
        batchLabel,
      }))
    );

    setSubmittedJobIds((prev) => [...created.map((c) => c.id), ...prev]);
    setBatchCandidates([]);
    setCurrentPages([]);
  };

  const trackedJobs = jobs.filter((j) => submittedJobIds.includes(j.id));
  const currentStep = pendingCropUrl
    ? 2
    : trackedJobs.some((j) => j.status === "processing" || j.status === "completed")
      ? 3
      : 1;

  return (
    <div className="space-y-6">
      {/* Header + Event Batch Input */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Camera className="h-6 w-6 text-blue-600" />
            CV Camera Scanner
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Capture physical CVs with auto boundary detection, perspective crop, and rapid event batch queueing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Input
            value={batchLabel}
            onChange={(e) => setBatchLabel(e.target.value)}
            placeholder="Event / Batch Label"
            aria-label="Event or batch label"
            className="w-full sm:w-48 h-9 text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fallbackInputRef.current?.click()}
          >
            <FileImage className="h-4 w-4" /> Native Camera / File
          </Button>
          <input
            ref={fallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFallbackPhotoSelect}
          />
        </div>
      </div>

      {/* 3-Step Workflow Indicator */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { step: 1, title: "1. Capture Pages", desc: "Live camera or gallery" },
          { step: 2, title: "2. Edge & Enhance", desc: "Auto boundary & contrast" },
          { step: 3, title: "3. OCR & Review", desc: "Extract & verify fields" },
        ].map((item) => {
          const active = currentStep === item.step;
          const done = currentStep > item.step;
          return (
            <div
              key={item.step}
              className={cn(
                "rounded-xl border px-3 py-2.5 transition-colors",
                active
                  ? "border-blue-600/70 bg-blue-50/70 dark:bg-blue-950/40"
                  : done
                    ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                    : "border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900"
              )}
            >
              <p
                className={cn(
                  "text-xs font-semibold truncate",
                  active
                    ? "text-blue-800 dark:text-blue-200"
                    : done
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-slate-700 dark:text-slate-300"
                )}
              >
                {item.title}
              </p>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                {item.desc}
              </p>
            </div>
          );
        })}
      </div>

      {/* Interactive Document Cropper Step */}
      {pendingCropUrl ? (
        <Card>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <DocumentCropper
              sourceDataUrl={pendingCropUrl}
              initialFilter={autoEnhance ? "enhanced" : "original"}
              onCancel={() => setPendingCropUrl(null)}
              onConfirm={handleCropConfirmed}
            />
            <div className="flex justify-end border-t border-slate-100 dark:border-slate-800 pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleQuickAddWithoutCrop}
              >
                Skip manual crop &amp; quick-add page
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Camera Viewport */}
          <Card className="lg:col-span-7 overflow-hidden">
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0 border-b border-slate-100 dark:border-slate-800">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      cameraState === "active"
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-slate-400"
                    )}
                  />
                  Live Camera Viewfinder
                </CardTitle>
                <CardDescription>
                  Hold steady over well-lit paper CV for crisp OCR accuracy
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                {torchSupported && (
                  <Button
                    type="button"
                    size="sm"
                    variant={torchOn ? "amber" : "outline"}
                    onClick={toggleTorch}
                    title="Toggle Flashlight"
                  >
                    <Flashlight className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleFlipCamera}
                  title="Switch Camera"
                >
                  <SwitchCamera className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => startCamera(facingMode)}
                  title="Restart Camera"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="relative bg-slate-950 aspect-[3/4] sm:aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={
                    cameraState === "active"
                      ? "h-full w-full object-cover"
                      : "hidden"
                  }
                />

                {/* Studio Scanner Reticle & Animated Beam */}
                {cameraState === "active" && (
                  <div className="pointer-events-none absolute inset-5 sm:inset-8 rounded-xl shadow-[0_0_0_9999px_rgba(2,6,23,0.34)]">
                    {/* 4 Corner Brackets */}
                    <span className="absolute -top-0.5 -left-0.5 h-7 w-7 border-t-[3px] border-l-[3px] border-blue-400 rounded-tl-lg" />
                    <span className="absolute -top-0.5 -right-0.5 h-7 w-7 border-t-[3px] border-r-[3px] border-blue-400 rounded-tr-lg" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-7 w-7 border-b-[3px] border-l-[3px] border-blue-400 rounded-bl-lg" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-7 w-7 border-b-[3px] border-r-[3px] border-blue-400 rounded-br-lg" />
                    {/* Subtle Scan Beam */}
                    <div className="animate-scan-beam absolute inset-x-3 h-0.5 bg-gradient-to-r from-transparent via-blue-400/90 to-transparent" />
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 max-w-[90%] text-center rounded-full bg-slate-950/70 backdrop-blur-xs px-3 py-1 text-[11px] font-medium text-blue-100 border border-white/15">
                      Align A4 / Letter CV within corners
                    </div>
                  </div>
                )}

                {cameraState === "requesting" && (
                  <div className="text-center text-white space-y-2.5 p-6">
                    <Loader2 className="h-9 w-9 animate-spin mx-auto text-blue-400" />
                    <p className="text-sm font-medium">Starting device camera...</p>
                  </div>
                )}

                {(cameraState === "denied" || cameraState === "unavailable") && (
                  <div className="text-center text-slate-200 max-w-md p-6 space-y-4">
                    <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                      <AlertCircle className="h-6 w-6 text-amber-400" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        Live Camera Unavailable
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {cameraError}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => startCamera(facingMode)}
                      >
                        <RefreshCw className="h-4 w-4" /> Retry Camera
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => fallbackInputRef.current?.click()}
                      >
                        <Camera className="h-4 w-4" /> Use Native Camera / Photo
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Studio Shutter Control Bar */}
              <div className="p-4 sm:px-6 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEnhance}
                    onChange={(e) => setAutoEnhance(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Auto-enhance contrast
                </label>

                <div className="flex items-center gap-3 ml-auto">
                  <Button
                    type="button"
                    size="lg"
                    disabled={cameraState !== "active"}
                    onClick={captureFrameFromVideo}
                    className="rounded-full px-6 shadow-md"
                  >
                    <Scan className="h-4 w-4" /> Capture CV Page
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right Column: Current Multi-Page Candidate + Batch Queue */}
          <div className="lg:col-span-5 min-w-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Current Candidate Pages</span>
                  <Badge variant="default" className="tabular-nums">
                    {currentPages.length} {currentPages.length === 1 ? "Page" : "Pages"}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Capture 1 or more pages for a candidate, then process or stage for batch scanning.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {currentPages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 p-7 text-center text-xs text-slate-500 space-y-1.5">
                    <Camera className="h-6 w-6 mx-auto text-slate-400" />
                    <p>No pages captured yet for this candidate.</p>
                    <p className="text-[11px] text-slate-400">
                      Click <strong>Capture CV Page</strong> or <strong>Native Camera / File</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {currentPages.map((page) => (
                      <div
                        key={page.id}
                        className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 shadow-2xs"
                      >
                        <img
                          src={page.imageDataUrl}
                          alt={`Captured CV page ${page.pageNumber}`}
                          className="h-28 w-full object-cover"
                        />
                        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/80 text-white text-[10px] font-medium px-1.5 py-0.5">
                          Page {page.pageNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCurrentPage(page.id)}
                          aria-label={`Remove page ${page.pageNumber}`}
                          className="absolute top-1.5 right-1.5 rounded-full bg-red-600/95 text-white p-1 shadow-xs hover:bg-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    disabled={currentPages.length === 0}
                    onClick={stageCurrentCandidateToBatch}
                  >
                    <Plus className="h-4 w-4" /> Save &amp; Next CV
                  </Button>
                  <Button
                    type="button"
                    className="flex-1"
                    disabled={
                      currentPages.length === 0 && batchCandidates.length === 0
                    }
                    onClick={handleProcessAll}
                  >
                    <Sparkles className="h-4 w-4" />
                    Process{" "}
                    {batchCandidates.length + (currentPages.length > 0 ? 1 : 0)}{" "}
                    with OCR
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Batch Staged Candidates */}
            {batchCandidates.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    Event Batch Staging ({batchCandidates.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {batchCandidates.map((bc) => (
                    <div
                      key={bc.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs bg-slate-50/50 dark:bg-slate-950/30"
                    >
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {bc.label}
                        </p>
                        <p className="text-slate-500">
                          {bc.pages.length} page(s) ready
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${bc.label}`}
                        onClick={() =>
                          setBatchCandidates((prev) =>
                            prev.filter((x) => x.id !== bc.id)
                          )
                        }
                        className="text-red-600 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Live OCR Processing Progress */}
            {trackedJobs.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">OCR Processing Queue</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {trackedJobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{job.label}</span>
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
                        <span>{job.error || job.progressLabel}</span>
                        {job.candidateId && (
                          <Button
                            type="button"
                            size="sm"
                            variant="link"
                            className="h-auto p-0 text-blue-700 font-semibold"
                            onClick={() =>
                              router.push(`/review?id=${job.candidateId}`)
                            }
                          >
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Review {job.candidateId}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}

                  {trackedJobs.some((j) => j.status === "completed") && (
                    <Button asChild variant="secondary" size="sm" className="w-full">
                      <Link href="/review">Open Candidate Review Queue</Link>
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
