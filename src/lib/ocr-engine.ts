import type { Worker } from "tesseract.js";

export interface OcrPageResult {
  text: string;
  confidence: number;
}

let sharedWorkerPromise: Promise<Worker> | null = null;
let progressSubscriber: ((progress: number, status: string) => void) | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (sharedWorkerPromise) return sharedWorkerPromise;

  sharedWorkerPromise = (async () => {
    const { createWorker, OEM } = await import("tesseract.js");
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

    return worker;
  })();

  try {
    return await sharedWorkerPromise;
  } catch (err) {
    sharedWorkerPromise = null;
    throw err;
  }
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
      const result = await worker.recognize(images[i]);
      const text = (result.data?.text || "").trim();
      const conf =
        typeof result.data?.confidence === "number"
          ? Math.max(0, Math.min(100, Math.round(result.data.confidence)))
          : 0;
      if (text) {
        pageTexts.push(text);
      }
      confidences.push(conf);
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

