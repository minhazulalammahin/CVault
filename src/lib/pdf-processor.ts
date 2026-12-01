import type { DocumentPage } from "@/types/candidate";
import { generateLocalId } from "@/lib/utils";

export interface ExtractedPdfResult {
  pages: DocumentPage[];
  extractedText: string;
  hasSelectableText: boolean;
}

export async function processPdfFile(
  file: File,
  onProgress?: (progress: number, label: string) => void
): Promise<ExtractedPdfResult> {
  const pdfjs = await import("pdfjs-dist");
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  pdfjs.GlobalWorkerOptions.workerSrc = `${origin}/pdfjs/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;

  const numPages = pdfDoc.numPages;
  const pages: DocumentPage[] = [];
  const textChunks: string[] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress?.(
      Math.round(((pageNum - 1) / numPages) * 100),
      `Rendering PDF page ${pageNum} of ${numPages}...`
    );

    const page = await pdfDoc.getPage(pageNum);

    // 1. Extract embedded text layer while preserving line breaks using Y positions
    const textContent = await page.getTextContent();
    let lastY: number | null = null;
    let pageText = "";

    for (const item of textContent.items) {
      if (!("str" in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        pageText += "\n";
      } else if (pageText.length > 0 && !pageText.endsWith("\n")) {
        pageText += " ";
      }
      pageText += item.str;
      if (y !== null) lastY = y;
    }

    if (pageText.trim()) {
      textChunks.push(pageText.trim());
    }

    // 2. Render page to high-resolution JPEG for visual viewer & scanned-PDF OCR fallback
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const imageDataUrl = canvas.toDataURL("image/jpeg", 0.9);

      pages.push({
        id: generateLocalId("pdfpage"),
        pageNumber: pageNum,
        mimeType: "image/jpeg",
        imageDataUrl,
        width: canvas.width,
        height: canvas.height,
        sourceType: "pdf",
        sourceFileName: file.name,
      });
    }
  }

  onProgress?.(100, "PDF pages ready");

  const extractedText = textChunks.join("\n\n--- Page Break ---\n\n");
  // Consider PDF to have selectable text if meaningful character count is present
  const hasSelectableText = extractedText.replace(/\s+/g, "").length >= 80;

  return {
    pages,
    extractedText,
    hasSelectableText,
  };
}

