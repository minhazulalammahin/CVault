"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_FULL_CORNERS,
  detectDocumentCornersFromDataUrl,
  processScannedImage,
  type QuadCorners,
  type ScanFilterMode,
} from "@/lib/image-processor";
import { cn } from "@/lib/utils";

interface DocumentCropperProps {
  sourceDataUrl: string;
  initialFilter?: ScanFilterMode;
  onCancel: () => void;
  onConfirm: (processed: {
    dataUrl: string;
    originalDataUrl: string;
    width: number;
    height: number;
  }) => void;
}

export function DocumentCropper({
  sourceDataUrl,
  initialFilter = "enhanced",
  onCancel,
  onConfirm,
}: DocumentCropperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [corners, setCorners] = useState<QuadCorners>(DEFAULT_FULL_CORNERS);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [filter, setFilter] = useState<ScanFilterMode>(initialFilter);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [detecting, setDetecting] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    setDetecting(true);
    detectDocumentCornersFromDataUrl(sourceDataUrl)
      .then((detected) => {
        if (active) setCorners(detected);
      })
      .catch(() => {
        if (active) setCorners(DEFAULT_FULL_CORNERS);
      })
      .finally(() => {
        if (active) setDetecting(false);
      });
    return () => {
      active = false;
    };
  }, [sourceDataUrl]);

  const updateCornerFromClient = (clientX: number, clientY: number) => {
    if (draggingIdx === null || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as QuadCorners;
      next[draggingIdx] = { x, y };
      return next;
    });
  };

  useEffect(() => {
    if (draggingIdx === null) return;
    const handleMove = (e: PointerEvent) => {
      e.preventDefault();
      updateCornerFromClient(e.clientX, e.clientY);
    };
    const handleUp = () => setDraggingIdx(null);

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingIdx]);

  const handleApply = async () => {
    setProcessing(true);
    try {
      const result = await processScannedImage({
        dataUrl: sourceDataUrl,
        corners,
        rotationDeg,
        filter,
      });
      onConfirm({
        dataUrl: result.dataUrl,
        originalDataUrl: sourceDataUrl,
        width: result.width,
        height: result.height,
      });
    } finally {
      setProcessing(false);
    }
  };

  const polygonPoints = corners
    .map((p) => `${p.x * 100},${p.y * 100}`)
    .join(" ");

  const filterModes: { id: ScanFilterMode; label: string }[] = [
    { id: "enhanced", label: "Auto Enhance" },
    { id: "bw", label: "B&W Document" },
    { id: "grayscale", label: "Grayscale" },
    { id: "original", label: "Original Color" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Scan className="h-4 w-4 text-blue-600" />
            Crop &amp; Enhance Document
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {detecting
              ? "Auto-detecting page edges..."
              : "Drag any of the 4 blue corner handles to fine-tune the document crop."}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCorners(DEFAULT_FULL_CORNERS)}
          >
            Reset Bounds
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRotationDeg((d) => (d + 270) % 360)}
            title="Rotate Left 90°"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRotationDeg((d) => (d + 90) % 360)}
            title="Rotate Right 90°"
          >
            <RotateCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Interactive Crop Canvas */}
      <div className="relative mx-auto w-full max-w-full flex items-center justify-center rounded-2xl bg-slate-950 p-5 sm:p-6 overflow-auto border border-slate-800">
        <div
          ref={containerRef}
          className="relative inline-block max-w-full select-none touch-none"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: "transform 180ms ease",
          }}
        >
          <img
            src={sourceDataUrl}
            alt="Document preview for boundary adjustment"
            className={cn(
              "block w-auto max-w-full rounded-md object-contain pointer-events-none",
              rotationDeg % 180 !== 0
                ? "max-h-[42vh] max-w-[42vh]"
                : "max-h-[52vh]",
              filter === "grayscale" && "grayscale",
              filter === "bw" && "grayscale contrast-200 brightness-110",
              filter === "enhanced" && "contrast-125 brightness-105"
            )}
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full pointer-events-none"
          >
            <polygon
              points={polygonPoints}
              fill="rgba(37, 99, 235, 0.14)"
              stroke="#60a5fa"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
          </svg>

          {corners.map((pt, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Adjust corner ${idx + 1}`}
              onPointerDown={(e) => {
                e.preventDefault();
                setDraggingIdx(idx);
              }}
              style={{
                left: `${pt.x * 100}%`,
                top: `${pt.y * 100}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full border-2 border-white bg-blue-600 shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing active:scale-110 transition-transform touch-none"
            >
              <span className="h-2 w-2 rounded-full bg-white" />
            </button>
          ))}
        </div>
      </div>

      {/* Filter Selector & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 mr-1 flex items-center gap-1">
            <Wand2 className="h-3.5 w-3.5" /> Filter:
          </span>
          {filterModes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setFilter(m.id)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                filter === m.id
                  ? "bg-blue-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <Button type="button" variant="outline" onClick={onCancel}>
            <X className="h-4 w-4" /> Cancel
          </Button>
          <Button type="button" onClick={handleApply} disabled={processing}>
            {processing ? (
              <>
                <Sparkles className="h-4 w-4 animate-spin" /> Enhancing...
              </>
            ) : (
              <>
                <Check className="h-4 w-4" /> Apply &amp; Add Page
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
