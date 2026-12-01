import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  EXCEL_HEADERS,
  generateCandidatesCsv,
  generateCandidatesWorkbookBuffer,
} from "./excel-export";
import { createSampleCandidates } from "./sample-data";
import type { CandidateRecord } from "@/types/candidate";

describe("Excel & CSV Export System", () => {
  const sampleRecords: CandidateRecord[] = createSampleCandidates().map(
    (s, idx) => ({
      ...s,
      id: idx + 1,
      candidateId: `CAND-${String(idx + 1).padStart(4, "0")}`,
    })
  );

  it("generates a formatted .xlsx workbook with all 18 headers, frozen header row, and auto-filter", async () => {
    const bytes = await generateCandidatesWorkbookBuffer(sampleRecords);
    expect(bytes.byteLength).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes.buffer as ArrayBuffer);
    const sheet = wb.getWorksheet("Candidates");
    expect(sheet).toBeDefined();
    if (!sheet) return;

    // Header row verification
    const headerRow = sheet.getRow(1);
    const actualHeaders: string[] = [];
    headerRow.eachCell((cell) => actualHeaders.push(String(cell.value)));
    expect(actualHeaders).toEqual([...EXCEL_HEADERS]);
    expect(headerRow.getCell(1).font?.bold).toBe(true);

    // Freeze top row & auto-filter verification
    const firstView = sheet.views[0] as
      | { state?: string; ySplit?: number }
      | undefined;
    expect(firstView?.state).toBe("frozen");
    expect(firstView?.ySplit).toBe(1);
    expect(sheet.autoFilter).toBeDefined();

    // Serial numbering and data integrity
    expect(sheet.getRow(2).getCell(1).value).toBe(1);
    expect(sheet.getRow(2).getCell(2).value).toBe("CAND-0001");
    expect(sheet.getRow(2).getCell(3).value).toBe("Nafisa Rahman");
    expect(sheet.getRow(5).getCell(1).value).toBe(4);
  });

  it("generates UTF-8 BOM CSV with escaped values", () => {
    const csv = generateCandidatesCsv(sampleRecords);
    expect(csv.startsWith("\uFEFFSerial Number,Candidate ID")).toBe(true);
    expect(csv).toContain("CAND-0001");
    expect(csv).toContain('"React, TypeScript, Next.js, Tailwind CSS, Node.js, PostgreSQL"');
  });
});
