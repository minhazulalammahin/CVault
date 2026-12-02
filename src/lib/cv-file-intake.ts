import { db } from "@/lib/db";
import { processScannedImage } from "@/lib/image-processor";
import { processPdfFile } from "@/lib/pdf-processor";
import { fileToDataUrl, generateLocalId } from "@/lib/utils";
import type { DocumentPage, ScanJob } from "@/types/candidate";

export const MAX_CV_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export interface PreparedCvUploadItem {
  id: string;
  fileName: string;
  fileSize: number;
  sourceType: "image" | "pdf";
  pages: DocumentPage[];
  preExtractedText?: string;
  perPageTexts?: (string | null)[];
  pdfDataUrl?: string;
}

export interface PrepareCvFilesResult {
  items: PreparedCvUploadItem[];
  warnings: string[];
}

export async function prepareCvFilesForUpload(
  fileList: FileList | File[],
  options: {
    autoEnhance?: boolean;
    existingQueueJobs?: ScanJob[];
    existingFileNames?: string[];
    onProgress?: (statusText: string) => void;
  } = {}
): Promise<PrepareCvFilesResult> {
  const files = Array.from(fileList);
  const items: PreparedCvUploadItem[] = [];
  const warnings: string[] = [];

  if (files.length === 0) {
    return { items, warnings };
  }

  // Gather existing uploaded filenames to prevent accidental duplicate re-uploads
  const knownNames = new Set<string>(
    (options.existingFileNames || []).map((n) => n.toLowerCase())
  );
  for (const job of options.existingQueueJobs || []) {
    if (job.status !== "failed") {
      if (job.pdfFileName) knownNames.add(job.pdfFileName.toLowerCase());
      if (job.label) knownNames.add(job.label.toLowerCase());
      job.pages.forEach((p) => {
        if (p.sourceFileName) knownNames.add(p.sourceFileName.toLowerCase());
      });
    }
  }

  try {
    const storedDocs = await db.documents.toArray();
    for (const doc of storedDocs) {
      if (doc.pdfFileName) knownNames.add(doc.pdfFileName.toLowerCase());
      for (const p of doc.pages || []) {
        if (p.sourceFileName) knownNames.add(p.sourceFileName.toLowerCase());
      }
    }
  } catch {
    // Non-blocking fallback if IndexedDB read is unavailable
  }

  const batchSignatures = new Set<string>();

  for (const file of files) {
    const lower = file.name.toLowerCase();
    const isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
    const isImage =
      file.type === "image/jpeg" ||
      file.type === "image/png" ||
      file.type === "image/webp" ||
      /\.(png|jpe?g|webp)$/i.test(lower);

    if (!isPdf && !isImage) {
      warnings.push(
        `Skipped "${file.name}" — only PDF, JPG, JPEG, PNG, and WEBP files are supported.`
      );
      continue;
    }

    if (file.size > MAX_CV_FILE_SIZE_BYTES) {
      warnings.push(
        `Skipped "${file.name}" — maximum supported file size is 25 MB.`
      );
      continue;
    }

    const sig = `${lower}::${file.size}`;
    if (batchSignatures.has(sig) || knownNames.has(lower)) {
      warnings.push(
        `Skipped "${file.name}" — this CV file appears to be already uploaded or queued.`
      );
      continue;
    }
    batchSignatures.add(sig);
    knownNames.add(lower);

    if (isPdf) {
      options.onProgress?.(`Rendering PDF "${file.name}"...`);
      const [pdfRes, pdfDataUrl] = await Promise.all([
        processPdfFile(file, (_pct, lbl) => options.onProgress?.(lbl)),
        fileToDataUrl(file),
      ]);

      items.push({
        id: generateLocalId("upload"),
        fileName: file.name,
        fileSize: file.size,
        sourceType: "pdf",
        pages: pdfRes.pages,
        preExtractedText: pdfRes.hasSelectableText
          ? pdfRes.extractedText
          : undefined,
        perPageTexts: pdfRes.perPageTexts,
        pdfDataUrl,
      });
    } else {
      options.onProgress?.(`Preparing image "${file.name}"...`);
      const rawUrl = await fileToDataUrl(file);
      const enhanced =
        options.autoEnhance !== false
          ? await processScannedImage({ dataUrl: rawUrl, filter: "enhanced" })
          : { dataUrl: rawUrl, width: 1200, height: 1600 };

      items.push({
        id: generateLocalId("upload"),
        fileName: file.name,
        fileSize: file.size,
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

  return { items, warnings };
}

