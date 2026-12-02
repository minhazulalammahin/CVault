"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { parseCVText } from "@/lib/cv-parser";
import {
  getSettings,
  recordScanHistory,
  saveCandidateWithDocuments,
} from "@/lib/db";
import { runOcrOnImages } from "@/lib/ocr-engine";
import { generateLocalId } from "@/lib/utils";
import type { DocumentPage, ScanJob } from "@/types/candidate";

export interface EnqueueCandidatePayload {
  label: string;
  sourceType: "camera" | "image" | "pdf";
  pages: DocumentPage[];
  preExtractedText?: string;
  perPageTexts?: (string | null)[];
  pdfDataUrl?: string;
  pdfFileName?: string;
  batchLabel?: string;
}

interface ScanQueueContextValue {
  jobs: ScanJob[];
  isProcessing: boolean;
  enqueueJobs: (items: EnqueueCandidatePayload[]) => ScanJob[];
  clearCompletedJobs: () => void;
  retryJob: (jobId: string) => void;
}

const ScanQueueContext = createContext<ScanQueueContextValue>({
  jobs: [],
  isProcessing: false,
  enqueueJobs: () => [],
  clearCompletedJobs: () => {},
  retryJob: () => {},
});

export function ScanQueueProvider({ children }: { children: React.ReactNode }) {
  const [jobs, setJobs] = useState<ScanJob[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const preTextMapRef = useRef<
    Map<
      string,
      { text?: string; perPageTexts?: (string | null)[]; batchLabel?: string }
    >
  >(new Map());
  const processingRef = useRef(false);

  const updateJob = useCallback((id: string, patch: Partial<ScanJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  const processNext = useCallback(
    async (currentJobs: ScanJob[]) => {
      if (processingRef.current) return;
      const next = currentJobs.find((j) => j.status === "queued");
      if (!next) {
        setIsProcessing(false);
        return;
      }

      processingRef.current = true;
      setIsProcessing(true);

      updateJob(next.id, {
        status: "processing",
        progress: 5,
        progressLabel: "Preparing document pages...",
        error: undefined,
      });

      try {
        const settings = await getSettings();
        const extra = preTextMapRef.current.get(next.id);
        let rawText = (extra?.text || "").trim();
        let ocrConfidence = 98;

        if (!rawText) {
          const perPage = extra?.perPageTexts;
          if (perPage && perPage.length === next.pages.length && perPage.some((t) => t !== null)) {
            const mergedPages: string[] = [];
            const ocrImages: string[] = [];
            const ocrSlots: number[] = [];

            perPage.forEach((txt, idx) => {
              if (txt) {
                mergedPages[idx] = txt;
              } else {
                ocrImages.push(next.pages[idx].imageDataUrl);
                ocrSlots.push(idx);
              }
            });

            if (ocrImages.length > 0) {
              const ocrRes = await runOcrOnImages(ocrImages, (pct, statusLabel) => {
                updateJob(next.id, {
                  progress: Math.max(8, Math.min(92, pct)),
                  progressLabel: statusLabel,
                });
              });
              const ocrParts = ocrRes.fullText.split("\n\n--- Page Break ---\n\n");
              ocrSlots.forEach((slotIdx, i) => {
                mergedPages[slotIdx] = ocrParts[i] || "";
              });
              ocrConfidence = Math.round(
                (ocrRes.averageConfidence * ocrSlots.length + 98 * (perPage.length - ocrSlots.length)) /
                  perPage.length
              );
            }
            rawText = mergedPages.filter(Boolean).join("\n\n--- Page Break ---\n\n");
          } else {
            const images = next.pages.map((p) => p.imageDataUrl);
            const ocrRes = await runOcrOnImages(images, (pct, statusLabel) => {
              updateJob(next.id, {
                progress: Math.max(8, Math.min(92, pct)),
                progressLabel: statusLabel,
              });
            });
            rawText = ocrRes.fullText;
            ocrConfidence = ocrRes.averageConfidence;
          }
        }

        if (!rawText.trim()) {
          throw new Error(
            "No readable text was detected. Try retaking the photo in brighter lighting or enhancing contrast."
          );
        }

        updateJob(next.id, {
          progress: 95,
          progressLabel: "Extracting structured candidate fields...",
        });

        const parsed = parseCVText(rawText, {
          customTechnicalSkills: settings.customTechnicalSkills,
          customSoftSkills: settings.customSoftSkills,
        });

        const nowIso = new Date().toISOString();
        const saved = await saveCandidateWithDocuments({
          candidate: {
            batchLabel: extra?.batchLabel || settings.defaultBatchLabel,
            fullName: parsed.fullName,
            email: parsed.email,
            phone: parsed.phone,
            technicalSkills: parsed.technicalSkills,
            softSkills: parsed.softSkills,
            education: parsed.education,
            university: parsed.university,
            department: parsed.department,
            experience: parsed.experience,
            experienceYears: parsed.experienceYears,
            projects: parsed.projects,
            certifications: parsed.certifications,
            linkedin: parsed.linkedin,
            github: parsed.github,
            portfolio: parsed.portfolio,
            address: parsed.address,
            status: "Pending",
            reviewState: "Needs Review", // Never auto-finalize without user review
            rawOcrText: parsed.rawText,
            ocrConfidence,
            fieldConfidence: parsed.fieldConfidence,
            uncertainFields: parsed.uncertainFields,
            scanDate: nowIso,
            updatedAt: nowIso,
            sourceType:
              next.sourceType === "camera"
                ? "camera"
                : next.sourceType === "pdf"
                  ? "pdf"
                  : "upload",
            pageCount: next.pages.length,
          },
          pages: next.pages,
          pdfDataUrl: next.pdfDataUrl,
          pdfFileName: next.pdfFileName,
        });

        await recordScanHistory({
          scanJobId: next.id,
          candidateId: saved.candidateId,
          candidateName: saved.fullName,
          sourceType: next.sourceType,
          pageCount: next.pages.length,
          ocrConfidence,
          status: "Needs Review",
          createdAt: nowIso,
        });

        updateJob(next.id, {
          status: "completed",
          progress: 100,
          progressLabel: `Ready for review (${saved.candidateId})`,
          candidateId: saved.candidateId,
          ocrConfidence,
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to process CV document.";
        await recordScanHistory({
          scanJobId: next.id,
          candidateName: next.label,
          sourceType: next.sourceType,
          pageCount: next.pages.length,
          ocrConfidence: 0,
          status: "Failed",
          errorMessage: msg,
          createdAt: new Date().toISOString(),
        }).catch(() => {});

        updateJob(next.id, {
          status: "failed",
          progress: 0,
          progressLabel: "Processing failed",
          error: msg,
        });
      } finally {
        processingRef.current = false;
      }
    },
    [updateJob]
  );

  useEffect(() => {
    const hasQueued = jobs.some((j) => j.status === "queued");
    if (hasQueued && !processingRef.current) {
      void processNext(jobs);
    } else if (!hasQueued && !processingRef.current) {
      setIsProcessing(false);
    }
  }, [jobs, processNext]);

  const enqueueJobs = useCallback((items: EnqueueCandidatePayload[]): ScanJob[] => {
    const created: ScanJob[] = items.map((item) => {
      const id = generateLocalId("scan");
      preTextMapRef.current.set(id, {
        text: item.preExtractedText,
        perPageTexts: item.perPageTexts,
        batchLabel: item.batchLabel,
      });
      return {
        id,
        label: item.label,
        sourceType: item.sourceType,
        pages: item.pages,
        pdfDataUrl: item.pdfDataUrl,
        pdfFileName: item.pdfFileName,
        status: "queued",
        progress: 0,
        progressLabel: "Queued for OCR...",
        createdAt: new Date().toISOString(),
      };
    });

    setJobs((prev) => [...created, ...prev]);
    return created;
  }, []);

  const clearCompletedJobs = useCallback(() => {
    setJobs((prev) =>
      prev.filter((j) => j.status === "queued" || j.status === "processing")
    );
  }, []);

  const retryJob = useCallback((jobId: string) => {
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: "queued",
              progress: 0,
              progressLabel: "Re-queued for OCR...",
              error: undefined,
            }
          : j
      )
    );
  }, []);

  return (
    <ScanQueueContext.Provider
      value={{
        jobs,
        isProcessing,
        enqueueJobs,
        clearCompletedJobs,
        retryJob,
      }}
    >
      {children}
    </ScanQueueContext.Provider>
  );
}

export function useScanQueue() {
  return useContext(ScanQueueContext);
}

