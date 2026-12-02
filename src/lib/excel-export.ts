import type { CandidateRecord } from "@/types/candidate";
import { NOT_FOUND } from "@/lib/cv-parser";
import { formatDisplayDateTime } from "@/lib/utils";

export const EXCEL_HEADERS = [
  "Serial Number",
  "Candidate ID",
  "Full Name",
  "Email",
  "Phone Number",
  "Technical Skills",
  "Soft Skills",
  "Education",
  "University",
  "Department",
  "Experience",
  "Projects",
  "Certifications",
  "LinkedIn",
  "GitHub",
  "Portfolio",
  "Candidate Status",
  "Scan Date",
] as const;

export interface ExportRow {
  "Serial Number": number;
  "Candidate ID": string;
  "Full Name": string;
  Email: string;
  "Phone Number": string;
  "Technical Skills": string;
  "Soft Skills": string;
  Education: string;
  University: string;
  Department: string;
  Experience: string;
  Projects: string;
  Certifications: string;
  LinkedIn: string;
  GitHub: string;
  Portfolio: string;
  "Candidate Status": string;
  "Scan Date": string;
}

function safeVal(v: string | undefined): string {
  const trimmed = (v || "").trim();
  return trimmed.length > 0 ? trimmed : NOT_FOUND;
}

export function candidateToExportRow(
  cand: CandidateRecord,
  serialNumber: number
): ExportRow {
  return {
    "Serial Number": serialNumber,
    "Candidate ID": cand.candidateId,
    "Full Name": safeVal(cand.fullName),
    Email: safeVal(cand.email),
    "Phone Number": safeVal(cand.phone),
    "Technical Skills":
      cand.technicalSkills.length > 0
        ? cand.technicalSkills.join(", ")
        : NOT_FOUND,
    "Soft Skills":
      cand.softSkills.length > 0 ? cand.softSkills.join(", ") : NOT_FOUND,
    Education: safeVal(cand.education),
    University: safeVal(cand.university),
    Department: safeVal(cand.department),
    Experience: safeVal(cand.experience),
    Projects: safeVal(cand.projects),
    Certifications: safeVal(cand.certifications),
    LinkedIn: safeVal(cand.linkedin),
    GitHub: safeVal(cand.github),
    Portfolio: safeVal(cand.portfolio),
    "Candidate Status": cand.status,
    "Scan Date": formatDisplayDateTime(cand.scanDate),
  };
}

const COLUMN_WIDTHS: number[] = [
  14, // Serial Number
  16, // Candidate ID
  24, // Full Name
  28, // Email
  18, // Phone Number
  36, // Technical Skills
  28, // Soft Skills
  26, // Education
  30, // University
  26, // Department
  42, // Experience
  40, // Projects
  32, // Certifications
  32, // LinkedIn
  28, // GitHub
  28, // Portfolio
  20, // Candidate Status
  22, // Scan Date
];

const STATUS_FILL_MAP: Record<string, { bg: string; fg: string }> = {
  Shortlisted: { bg: "FFD1FAE5", fg: "FF065F46" },
  Selected: { bg: "FFDBEAFE", fg: "FF1E40AF" },
  "Interview Scheduled": { bg: "FFFEF3C7", fg: "FF92400E" },
  Pending: { bg: "FFF1F5F9", fg: "FF334155" },
  Rejected: { bg: "FFFEE2E2", fg: "FF991B1B" },
};

export async function generateCandidatesWorkbookBuffer(
  candidates: CandidateRecord[],
  sheetTitle = "Candidates"
): Promise<Uint8Array> {
  const excelJsModule = await import("exceljs");
  const ExcelJS =
    excelJsModule.default ??
    (excelJsModule as unknown as typeof import("exceljs"));
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CV Scanner AI";
  workbook.created = new Date();
  workbook.modified = new Date();

  const sheet = workbook.addWorksheet(sheetTitle, {
    views: [{ state: "frozen", ySplit: 1 }],
    properties: { defaultRowHeight: 22 },
  });

  // Define columns with widths
  sheet.columns = EXCEL_HEADERS.map((header, idx) => ({
    header,
    key: header,
    width: COLUMN_WIDTHS[idx] || 22,
  }));

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E40AF" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      bottom: { style: "medium", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FF3B82F6" } },
      right: { style: "thin", color: { argb: "FF3B82F6" } },
    };
  });

  // Add candidate rows
  candidates.forEach((cand, idx) => {
    const rowData = candidateToExportRow(cand, idx + 1);
    const row = sheet.addRow(rowData);

    const isEven = idx % 2 === 1;
    row.eachCell((cell, colNumber) => {
      cell.font = {
        name: "Calibri",
        size: 10.5,
        color:
          String(cell.value) === NOT_FOUND
            ? { argb: "FF94A3B8" }
            : { argb: "FF0F172A" },
      };
      cell.alignment = {
        vertical: "top",
        horizontal: colNumber === 1 ? "center" : "left",
        wrapText: true,
      };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };

      // Status pill cell styling (Column 17 = Candidate Status)
      if (colNumber === 17) {
        const statusStyle = STATUS_FILL_MAP[cand.status];
        if (statusStyle) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: statusStyle.bg },
          };
          cell.font = {
            name: "Calibri",
            size: 10.5,
            bold: true,
            color: { argb: statusStyle.fg },
          };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
      } else if (isEven) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
    });

    // Dynamic row height based on longest wrapped cell
    const maxLen = Math.max(
      rowData["Technical Skills"].length,
      rowData.Experience.length,
      rowData.Projects.length
    );
    if (maxLen > 120) {
      row.height = 54;
    } else if (maxLen > 60) {
      row.height = 36;
    } else {
      row.height = 24;
    }
  });

  // Enable Excel AutoFilter on all 18 columns
  const lastRowNumber = Math.max(1, candidates.length + 1);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: lastRowNumber, column: EXCEL_HEADERS.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCandidatesCsv(candidates: CandidateRecord[]): string {
  const headerLine = EXCEL_HEADERS.map(escapeCsvField).join(",");
  const lines = candidates.map((cand, idx) => {
    const row = candidateToExportRow(cand, idx + 1);
    return EXCEL_HEADERS.map((col) => escapeCsvField(row[col])).join(",");
  });
  // UTF-8 BOM for seamless Microsoft Excel opening
  return "\uFEFF" + [headerLine, ...lines].join("\r\n");
}

export async function downloadCandidatesXlsx(
  candidates: CandidateRecord[],
  filenamePrefix = "cv-scanner-candidates"
): Promise<void> {
  const bytes = await generateCandidatesWorkbookBuffer(candidates);
  const blob = new Blob([bytes as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBrowserDownload(blob, `${filenamePrefix}-${dateStamp()}.xlsx`);
}

export function downloadCandidatesCsv(
  candidates: CandidateRecord[],
  filenamePrefix = "cv-scanner-candidates"
): void {
  const csv = generateCandidatesCsv(candidates);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerBrowserDownload(blob, `${filenamePrefix}-${dateStamp()}.csv`);
}

function dateStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

