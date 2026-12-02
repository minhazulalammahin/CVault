import type { DocumentPage } from "@/types/candidate";
import { generateLocalId } from "@/lib/utils";

export interface ExtractedPdfResult {
  pages: DocumentPage[];
  extractedText: string;
  /** Per-page selectable text (null when that page needs image OCR) */
  perPageTexts: (string | null)[];
  hasSelectableText: boolean;
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

function rebuildLinesFromItems(items: PositionedTextItem[]): string[] {
  if (items.length === 0) return [];
  // Sort top-to-bottom (PDF Y grows upwards), then left-to-right
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedTextItem[][] = [];
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= 4) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  return rows
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      let line = "";
      let prevEnd = -Infinity;
      for (const seg of row) {
        if (!seg.str) continue;
        if (line.length > 0) {
          const gap = seg.x - prevEnd;
          if (gap > 2 && !line.endsWith(" ") && !seg.str.startsWith(" ")) {
            line += " ";
          }
        }
        line += seg.str;
        prevEnd = seg.x + seg.width;
      }
      return line.trim();
    })
    .filter(Boolean);
}

/**
 * Reconstructs reading order for both single-column and two-column PDF pages
 * so sidebar columns do not scramble main-column experience/education lines.
 */
function reconstructPdfPageText(
  items: PositionedTextItem[],
  pageWidth: number,
  pageHeight: number
): string {
  if (items.length === 0) return "";

  const headerCutoffY = pageHeight * 0.8; // Top 20% often spans full width
  const bodyItems = items.filter((it) => it.y < headerCutoffY);

  // Detect a vertical gutter between 30% and 65% of page width
  if (bodyItems.length >= 12 && pageWidth > 0) {
    let bestSplitX: number | null = null;
    let bestBalance = 0;

    for (let frac = 0.32; frac <= 0.62; frac += 0.03) {
      const splitX = pageWidth * frac;
      let crossing = 0;
      let leftCount = 0;
      let rightCount = 0;

      for (const it of bodyItems) {
        const endX = it.x + it.width;
        if (it.x < splitX - 6 && endX > splitX + 6) {
          crossing++;
        } else if (endX <= splitX + 6) {
          leftCount++;
        } else {
          rightCount++;
        }
      }

      if (crossing <= 2 && leftCount >= 5 && rightCount >= 5) {
        const balance = Math.min(leftCount, rightCount);
        if (balance > bestBalance) {
          bestBalance = balance;
          bestSplitX = splitX;
        }
      }
    }

    if (bestSplitX !== null) {
      const headerItems = items.filter((it) => it.y >= headerCutoffY);
      const leftItems = bodyItems.filter((it) => it.x < bestSplitX!);
      const rightItems = bodyItems.filter((it) => it.x >= bestSplitX!);

      return [
        ...rebuildLinesFromItems(headerItems),
        ...rebuildLinesFromItems(leftItems),
        ...rebuildLinesFromItems(rightItems),
      ].join("\n");
    }
  }

  return rebuildLinesFromItems(items).join("\n");
}

function isReadablePdfText(text: string): boolean {
  const alphaCount = (text.match(/[A-Za-z]/g) || []).length;
  if (alphaCount < 40) return false;
  // Reject broken/garbled glyph mappings where replacement/control chars dominate
  const weirdCount = (text.match(/[\uFFFD]/g) || []).length;
  return weirdCount < alphaCount * 0.1;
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
  const perPageTexts: (string | null)[] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress?.(
      Math.round(((pageNum - 1) / numPages) * 100),
      `Rendering PDF page ${pageNum} of ${numPages}...`
    );

    const page = await pdfDoc.getPage(pageNum);
    const textViewport = page.getViewport({ scale: 1.0 });

    // 1. Extract embedded text layer with column-aware reading order
    const textContent = await page.getTextContent();
    const positioned: PositionedTextItem[] = [];
    for (const item of textContent.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      const y = Array.isArray(item.transform) ? item.transform[5] : 0;
      positioned.push({
        str: item.str,
        x,
        y,
        width: typeof item.width === "number" ? item.width : item.str.length * 4,
      });
    }

    const reconstructed = reconstructPdfPageText(
      positioned,
      textViewport.width,
      textViewport.height
    ).trim();

    perPageTexts.push(isReadablePdfText(reconstructed) ? reconstructed : null);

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
      const imageDataUrl = canvas.toDataURL("image/jpeg", 0.92);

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

  const validTexts = perPageTexts.filter((t): t is string => Boolean(t));
  const hasSelectableText =
    perPageTexts.length > 0 && perPageTexts.every((t) => t !== null);
  const extractedText = validTexts.join("\n\n--- Page Break ---\n\n");

  return {
    pages,
    extractedText,
    perPageTexts,
    hasSelectableText,
  };
}
