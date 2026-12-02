import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  EXCEL_HEADERS,
  generateCandidatesCsv,
  generateCandidatesWorkbookBuffer,
} from "./excel-export";
import type { CandidateRecord } from "@/types/candidate";

function buildTestRecords(): CandidateRecord[] {
  const now = "2026-12-01T10:00:00.000Z";
  const defaultConfidence = {
    fullName: "high" as const,
    email: "high" as const,
    phone: "high" as const,
    technicalSkills: "high" as const,
    softSkills: "high" as const,
    education: "high" as const,
    university: "high" as const,
    department: "high" as const,
    experience: "high" as const,
    projects: "high" as const,
    certifications: "high" as const,
    linkedin: "high" as const,
    github: "high" as const,
    portfolio: "missing" as const,
    address: "medium" as const,
  };

  return [
    {
      id: 1,
      candidateId: "CAND-0001",
      batchLabel: "Event Batch A",
      fullName: "Nafisa Rahman",
      email: "nafisa.rahman@example.com",
      phone: "+8801712345678",
      technicalSkills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "Node.js", "PostgreSQL"],
      softSkills: ["Communication", "Leadership"],
      education: "B.Sc. in Computer Science & Engineering",
      university: "Bangladesh University of Engineering and Technology",
      department: "Computer Science & Engineering",
      experience: "Frontend Engineer (2023 - Present)",
      experienceYears: 3,
      projects: "Analytics Dashboard",
      certifications: "AWS Certified Cloud Practitioner",
      linkedin: "https://linkedin.com/in/nafisa-rahman",
      github: "https://github.com/nafisa-dev",
      portfolio: "Not Found",
      address: "Dhaka",
      status: "Shortlisted",
      reviewState: "Approved",
      rawOcrText: "Nafisa Rahman",
      ocrConfidence: 94,
      fieldConfidence: defaultConfidence,
      uncertainFields: ["portfolio"],
      scanDate: now,
      updatedAt: now,
      sourceType: "camera",
      pageCount: 1,
    },
    {
      id: 2,
      candidateId: "CAND-0002",
      batchLabel: "Event Batch A",
      fullName: "Tanvir Ahmed",
      email: "tanvir@example.com",
      phone: "+8801819876543",
      technicalSkills: ["Python", "Django", "Docker"],
      softSkills: ["Problem Solving"],
      education: "B.Sc. in Software Engineering",
      university: "University of Dhaka",
      department: "Software Engineering",
      experience: "Backend Engineer (2022 - Present)",
      experienceYears: 4,
      projects: "Billing API",
      certifications: "Not Found",
      linkedin: "https://linkedin.com/in/tanvir",
      github: "Not Found",
      portfolio: "Not Found",
      address: "Not Found",
      status: "Pending",
      reviewState: "Needs Review",
      rawOcrText: "Tanvir Ahmed",
      ocrConfidence: 88,
      fieldConfidence: defaultConfidence,
      uncertainFields: ["certifications"],
      scanDate: now,
      updatedAt: now,
      sourceType: "pdf",
      pageCount: 2,
    },
  ];
}

describe("Excel & CSV Export System", () => {
  const testRecords = buildTestRecords();

  it("generates a formatted .xlsx workbook with all 18 headers, frozen header row, and auto-filter", async () => {
    const bytes = await generateCandidatesWorkbookBuffer(testRecords);
    expect(bytes.byteLength).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes.buffer as ArrayBuffer);
    const sheet = wb.getWorksheet("Candidates");
    expect(sheet).toBeDefined();
    if (!sheet) return;

    const headerRow = sheet.getRow(1);
    const actualHeaders: string[] = [];
    headerRow.eachCell((cell) => actualHeaders.push(String(cell.value)));
    expect(actualHeaders).toEqual([...EXCEL_HEADERS]);
    expect(headerRow.getCell(1).font?.bold).toBe(true);

    const firstView = sheet.views[0] as
      | { state?: string; ySplit?: number }
      | undefined;
    expect(firstView?.state).toBe("frozen");
    expect(firstView?.ySplit).toBe(1);
    expect(sheet.autoFilter).toBeDefined();

    expect(sheet.getRow(2).getCell(1).value).toBe(1);
    expect(sheet.getRow(2).getCell(2).value).toBe("CAND-0001");
    expect(sheet.getRow(2).getCell(3).value).toBe("Nafisa Rahman");
    expect(sheet.getRow(3).getCell(1).value).toBe(2);
    expect(sheet.getRow(3).getCell(12).value).toBe("Billing API");
    expect(sheet.getRow(3).getCell(13).value).toBe("Not Found");
  });

  it("generates UTF-8 BOM CSV with escaped values", () => {
    const csv = generateCandidatesCsv(testRecords);
    expect(csv.startsWith("\uFEFFSerial Number,Candidate ID")).toBe(true);
    expect(csv).toContain("CAND-0001");
    expect(csv).toContain(
      '"React, TypeScript, Next.js, Tailwind CSS, Node.js, PostgreSQL"'
    );
  });
});
