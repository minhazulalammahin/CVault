export type CandidateStatus =
  | "Pending"
  | "Shortlisted"
  | "Rejected"
  | "Interview Scheduled"
  | "Selected";

export type ReviewState = "Needs Review" | "Approved";

export type FieldConfidence = "high" | "medium" | "low" | "missing";

export type ExtractedFieldKey =
  | "fullName"
  | "email"
  | "phone"
  | "technicalSkills"
  | "softSkills"
  | "education"
  | "university"
  | "department"
  | "experience"
  | "projects"
  | "certifications"
  | "linkedin"
  | "github"
  | "portfolio"
  | "address";

export interface DocumentPage {
  id: string;
  pageNumber: number;
  mimeType: string;
  /** Data URL (or Object URL) for fast rendering and offline IndexedDB backup */
  imageDataUrl: string;
  /** Original uncropped/unenhanced image data URL when available */
  originalDataUrl?: string;
  width?: number;
  height?: number;
  sourceType: "camera" | "image" | "pdf";
  sourceFileName?: string;
}

export interface CandidateRecord {
  id?: number;
  /** Sequential human-readable ID, e.g. CAND-0001 */
  candidateId: string;
  /** Event / batch label */
  batchLabel: string;

  // 15 extracted fields
  fullName: string;
  email: string;
  phone: string;
  technicalSkills: string[];
  softSkills: string[];
  education: string;
  university: string;
  department: string;
  experience: string;
  experienceYears?: number;
  projects: string;
  certifications: string;
  linkedin: string;
  github: string;
  portfolio: string;
  address: string;

  // Metadata & workflow
  status: CandidateStatus;
  reviewState: ReviewState;
  rawOcrText: string;
  ocrConfidence: number; // 0-100
  fieldConfidence: Record<ExtractedFieldKey, FieldConfidence>;
  uncertainFields: ExtractedFieldKey[];
  scanDate: string; // ISO string
  updatedAt: string; // ISO string
  sourceType: "camera" | "upload" | "pdf" | "manual";
  pageCount: number;
  notes?: string;
}

export interface CandidateDocumentStore {
  id?: number;
  candidateId: string;
  pages: DocumentPage[];
  pdfDataUrl?: string;
  pdfFileName?: string;
  createdAt: string;
}

export interface ScanJob {
  id: string;
  label: string;
  sourceType: "camera" | "image" | "pdf";
  pages: DocumentPage[];
  pdfDataUrl?: string;
  pdfFileName?: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress: number;
  progressLabel: string;
  error?: string;
  candidateId?: string;
  ocrConfidence?: number;
  createdAt: string;
}

export interface ScanHistoryEntry {
  id?: number;
  scanJobId: string;
  candidateId?: string;
  candidateName: string;
  sourceType: "camera" | "image" | "pdf";
  pageCount: number;
  ocrConfidence: number;
  status: "Needs Review" | "Approved" | "Failed";
  errorMessage?: string;
  createdAt: string;
}

export interface AppSettings {
  id: string; // "default"
  theme: "light" | "dark" | "system";
  defaultBatchLabel: string;
  autoEnhanceScans: boolean;
  customTechnicalSkills: string[];
  customSoftSkills: string[];
  candidateIdPrefix: string;
  lastUpdated: string;
}

export interface ParsedCVResult {
  fullName: string;
  email: string;
  phone: string;
  technicalSkills: string[];
  softSkills: string[];
  education: string;
  university: string;
  department: string;
  experience: string;
  experienceYears?: number;
  projects: string;
  certifications: string;
  linkedin: string;
  github: string;
  portfolio: string;
  address: string;
  fieldConfidence: Record<ExtractedFieldKey, FieldConfidence>;
  uncertainFields: ExtractedFieldKey[];
  rawText: string;
}

