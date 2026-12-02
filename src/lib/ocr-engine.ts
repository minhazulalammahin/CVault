import type { Worker } from "tesseract.js";
import { prepareImageForOcr } from "@/lib/image-processor";

export interface OcrPageResult {
  text: string;
  confidence: number;
}

let sharedWorkerPromise: Promise<Worker> | null = null;
let progressSubscriber: ((progress: number, status: string) => void) | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (sharedWorkerPromise) return sharedWorkerPromise;

  sharedWorkerPromise = (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";

    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: `${origin}/tesseract/worker.min.js`,
      corePath: `${origin}/tesseract`,
      langPath: `${origin}/tesseract`,
      gzip: true,
      workerBlobURL: false,
      logger: (m) => {
        if (progressSubscriber && typeof m.progress === "number") {
          progressSubscriber(Math.round(m.progress * 100), m.status || "Running OCR");
        }
      },
    });

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });

    return worker;
  })();

  try {
    return await sharedWorkerPromise;
  } catch (err) {
    sharedWorkerPromise = null;
    throw err;
  }
}

function scoreOcrReadability(text: string, confidence: number): number {
  const words = text.match(/[A-Za-z]{2,}/g) || [];
  return confidence * 1.2 + Math.min(80, words.length * 0.6);
}

export async function runOcrOnImages(
  images: string[],
  onProgress?: (overallProgress: number, statusLabel: string) => void
): Promise<{ fullText: string; averageConfidence: number }> {
  if (images.length === 0) {
    throw new Error("No document pages provided for OCR.");
  }

  const worker = await getOcrWorker();
  const pageTexts: string[] = [];
  const confidences: number[] = [];

  for (let i = 0; i < images.length; i++) {
    const pageIndex = i;
    progressSubscriber = (pct, status) => {
      const base = (pageIndex / images.length) * 100;
      const slice = pct / images.length;
      onProgress?.(
        Math.min(99, Math.round(base + slice)),
        `Page ${pageIndex + 1}/${images.length}: ${status}`
      );
    };

    try {
      const prepared = await prepareImageForOcr(images[i], 0);
      const result = await worker.recognize(prepared);
      let bestText = (result.data?.text || "").trim();
      let bestConf =
        typeof result.data?.confidence === "number"
          ? Math.max(0, Math.min(100, Math.round(result.data.confidence)))
          : 0;

      // Auto orientation fallback when scan may be sideways or upside-down
      const alphaCount = (bestText.match(/[A-Za-z]/g) || []).length;
      if (bestConf < 48 || alphaCount < 35) {
        let bestScore = scoreOcrReadability(bestText, bestConf);
        for (const rot of [90, 270, 180]) {
          const rotated = await prepareImageForOcr(images[i], rot);
          const attempt = await worker.recognize(rotated);
          const attemptText = (attempt.data?.text || "").trim();
          const attemptConf =
            typeof attempt.data?.confidence === "number"
              ? Math.max(0, Math.min(100, Math.round(attempt.data.confidence)))
              : 0;
          const attemptScore = scoreOcrReadability(attemptText, attemptConf);
          if (attemptScore > bestScore + 12) {
            bestScore = attemptScore;
            bestText = attemptText;
            bestConf = attemptConf;
          }
          if (bestConf >= 75) break;
        }
      }

      if (bestText) {
        pageTexts.push(bestText);
      }
      confidences.push(bestConf);
    } finally {
      progressSubscriber = null;
    }
  }

  onProgress?.(100, "OCR complete");

  const avgConf =
    confidences.length > 0
      ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length)
      : 0;

  return {
    fullText: pageTexts.join("\n\n--- Page Break ---\n\n"),
    averageConfidence: avgConf,
  };
}

export async function terminateOcrWorker(): Promise<void> {
  if (!sharedWorkerPromise) return;
  try {
    const worker = await sharedWorkerPromise;
    await worker.terminate();
  } finally {
    sharedWorkerPromise = null;
  }
}
