import Dexie, { type EntityTable } from "dexie";
import { createSampleCandidates } from "@/lib/sample-data";
import type {
  AppSettings,
  CandidateDocumentStore,
  CandidateRecord,
  CandidateStatus,
  DocumentPage,
  ScanHistoryEntry,
} from "@/types/candidate";

interface MetaCounter {
  key: string;
  value: number;
}

class CVScannerDatabase extends Dexie {
  candidates!: EntityTable<CandidateRecord, "id">;
  documents!: EntityTable<CandidateDocumentStore, "id">;
  scanHistory!: EntityTable<ScanHistoryEntry, "id">;
  settings!: EntityTable<AppSettings, "id">;
  meta!: EntityTable<MetaCounter, "key">;

  constructor() {
    super("cv_scanner_ai_db");
    this.version(1).stores({
      candidates:
        "++id, &candidateId, fullName, email, phone, status, reviewState, scanDate, batchLabel, *technicalSkills",
      documents: "++id, &candidateId, createdAt",
      scanHistory: "++id, scanJobId, candidateId, status, createdAt",
      settings: "&id",
      meta: "&key",
    });
  }
}

export const db = new CVScannerDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  id: "default",
  theme: "light",
  defaultBatchLabel: "Recruitment Event 2026",
  autoEnhanceScans: true,
  customTechnicalSkills: [],
  customSoftSkills: [],
  candidateIdPrefix: "CAND",
  lastUpdated: new Date().toISOString(),
};

export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get("default");
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function updateSettings(
  patch: Partial<Omit<AppSettings, "id">>
): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    id: "default",
    lastUpdated: new Date().toISOString(),
  };
  await db.settings.put(next);
  return next;
}

export async function generateNextCandidateId(prefix = "CAND"): Promise<string> {
  return db.transaction("rw", db.meta, db.candidates, async () => {
    const counter = await db.meta.get("candidateCounter");
    let nextNum = (counter?.value ?? 0) + 1;

    // Ensure sequential ID stays strictly ahead of existing candidate numbers
    const all = await db.candidates.toArray();
    for (const c of all) {
      const m = c.candidateId.match(/(\d+)$/);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num >= nextNum) nextNum = num + 1;
      }
    }

    await db.meta.put({ key: "candidateCounter", value: nextNum });
    return `${prefix}-${String(nextNum).padStart(4, "0")}`;
  });
}

export async function saveCandidateWithDocuments(params: {
  candidate: Omit<CandidateRecord, "id" | "candidateId"> & { candidateId?: string };
  pages: DocumentPage[];
  pdfDataUrl?: string;
  pdfFileName?: string;
}): Promise<CandidateRecord> {
  const settings = await getSettings();
  const candidateId =
    params.candidate.candidateId ||
    (await generateNextCandidateId(settings.candidateIdPrefix));

  const record: CandidateRecord = {
    ...params.candidate,
    candidateId,
  };

  await db.transaction("rw", db.candidates, db.documents, async () => {
    const existing = await db.candidates
      .where("candidateId")
      .equals(candidateId)
      .first();

    if (existing?.id) {
      record.id = existing.id;
      await db.candidates.put(record);
    } else {
      const id = await db.candidates.add(record);
      record.id = id;
    }

    const existingDoc = await db.documents
      .where("candidateId")
      .equals(candidateId)
      .first();

    const docStore: CandidateDocumentStore = {
      id: existingDoc?.id,
      candidateId,
      pages: params.pages,
      pdfDataUrl: params.pdfDataUrl,
      pdfFileName: params.pdfFileName,
      createdAt: existingDoc?.createdAt || new Date().toISOString(),
    };
    await db.documents.put(docStore);
  });

  return record;
}

export async function updateCandidateRecord(
  candidateId: string,
  updates: Partial<CandidateRecord>
): Promise<CandidateRecord | undefined> {
  const existing = await db.candidates
    .where("candidateId")
    .equals(candidateId)
    .first();
  if (!existing || existing.id === undefined) return undefined;

  const updated: CandidateRecord = {
    ...existing,
    ...updates,
    candidateId: existing.candidateId,
    updatedAt: new Date().toISOString(),
  };
  await db.candidates.put(updated);
  return updated;
}

export async function updateCandidateStatus(
  candidateId: string,
  status: CandidateStatus
): Promise<void> {
  await updateCandidateRecord(candidateId, { status });
}

export async function deleteCandidateAndDocs(candidateId: string): Promise<void> {
  await db.transaction("rw", db.candidates, db.documents, async () => {
    await db.candidates.where("candidateId").equals(candidateId).delete();
    await db.documents.where("candidateId").equals(candidateId).delete();
  });
}

export async function bulkDeleteCandidates(candidateIds: string[]): Promise<void> {
  if (candidateIds.length === 0) return;
  await db.transaction("rw", db.candidates, db.documents, async () => {
    await db.candidates.where("candidateId").anyOf(candidateIds).delete();
    await db.documents.where("candidateId").anyOf(candidateIds).delete();
  });
}

export async function recordScanHistory(
  entry: Omit<ScanHistoryEntry, "id">
): Promise<number> {
  return (await db.scanHistory.add(entry)) as number;
}

export interface FullBackupPayload {
  version: 1;
  exportedAt: string;
  candidates: CandidateRecord[];
  documents: CandidateDocumentStore[];
  scanHistory: ScanHistoryEntry[];
  settings: AppSettings;
}

export async function exportFullBackup(): Promise<FullBackupPayload> {
  const [candidates, documents, scanHistory, settings] = await Promise.all([
    db.candidates.toArray(),
    db.documents.toArray(),
    db.scanHistory.toArray(),
    getSettings(),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    candidates,
    documents,
    scanHistory,
    settings,
  };
}

export async function importFullBackup(
  payload: FullBackupPayload,
  mode: "replace" | "merge" = "merge"
): Promise<{ importedCandidates: number }> {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.candidates)) {
    throw new Error("Invalid backup file format.");
  }

  let importedCandidates = 0;

  await db.transaction(
    "rw",
    db.candidates,
    db.documents,
    db.scanHistory,
    db.settings,
    db.meta,
    async () => {
      if (mode === "replace") {
        await db.candidates.clear();
        await db.documents.clear();
        await db.scanHistory.clear();
      }

      const docsByCandId = new Map(
        (payload.documents || []).map((d) => [d.candidateId, d])
      );

      for (const cand of payload.candidates) {
        const existing = await db.candidates
          .where("candidateId")
          .equals(cand.candidateId)
          .first();

        const { id: _ignoreId, ...candRest } = cand;
        void _ignoreId;

        if (existing) {
          if (mode === "replace") {
            await db.candidates.put({ ...candRest, id: existing.id });
          } else {
            // Merge without overwriting IDs: assign fresh sequential ID
            const newId = await generateNextCandidateId();
            await db.candidates.add({ ...candRest, candidateId: newId });
            const doc = docsByCandId.get(cand.candidateId);
            if (doc) {
              const { id: _docId, ...docRest } = doc;
              void _docId;
              await db.documents.add({ ...docRest, candidateId: newId });
            }
          }
        } else {
          await db.candidates.add(candRest);
          const doc = docsByCandId.get(cand.candidateId);
          if (doc) {
            const { id: _docId, ...docRest } = doc;
            void _docId;
            await db.documents.add(docRest);
          }
        }
        importedCandidates++;
      }

      if (mode === "replace" && Array.isArray(payload.scanHistory)) {
        for (const h of payload.scanHistory) {
          const { id: _hId, ...hRest } = h;
          void _hId;
          await db.scanHistory.add(hRest);
        }
      }

      if (payload.settings) {
        await db.settings.put({ ...payload.settings, id: "default" });
      }
    }
  );

  return { importedCandidates };
}

export async function loadSampleDataset(): Promise<number> {
  const samples = createSampleCandidates();
  let added = 0;
  for (const sample of samples) {
    const candidateId = await generateNextCandidateId();
    // Generate a clean SVG-based preview page so sample candidates also have viewable CV documents
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1050" viewBox="0 0 800 1050">
      <rect width="800" height="1050" fill="#ffffff"/>
      <rect x="0" y="0" width="800" height="130" fill="#1e40af"/>
      <text x="48" y="64" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#ffffff">${sample.fullName}</text>
      <text x="48" y="98" font-family="Arial, sans-serif" font-size="16" fill="#dbeafe">${sample.email}  |  ${sample.phone}  |  ${sample.address}</text>
      <text x="48" y="185" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#1e3a8a">EDUCATION</text>
      <text x="48" y="215" font-family="Arial, sans-serif" font-size="15" fill="#334155">${sample.education}</text>
      <text x="48" y="240" font-family="Arial, sans-serif" font-size="14" fill="#64748b">${sample.university}</text>
      <text x="48" y="300" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#1e3a8a">TECHNICAL SKILLS</text>
      <text x="48" y="330" font-family="Arial, sans-serif" font-size="14" fill="#334155">${sample.technicalSkills.join(", ")}</text>
      <text x="48" y="390" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#1e3a8a">EXPERIENCE</text>
      <text x="48" y="420" font-family="Arial, sans-serif" font-size="14" fill="#334155">${sample.experience.slice(0, 88)}</text>
      <text x="48" y="480" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#1e3a8a">PROJECTS</text>
      <text x="48" y="510" font-family="Arial, sans-serif" font-size="14" fill="#334155">${sample.projects.slice(0, 88)}</text>
    </svg>`;
    const dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;

    await saveCandidateWithDocuments({
      candidate: { ...sample, candidateId },
      pages: [
        {
          id: `${candidateId}-p1`,
          pageNumber: 1,
          mimeType: "image/svg+xml",
          imageDataUrl: dataUrl,
          sourceType: sample.sourceType === "pdf" ? "pdf" : "image",
          sourceFileName: `${candidateId}.svg`,
        },
      ],
    });
    await recordScanHistory({
      scanJobId: `sample-${candidateId}`,
      candidateId,
      candidateName: sample.fullName,
      sourceType: sample.sourceType === "pdf" ? "pdf" : "image",
      pageCount: sample.pageCount,
      ocrConfidence: sample.ocrConfidence,
      status: sample.reviewState,
      createdAt: sample.scanDate,
    });
    added++;
  }
  return added;
}

export async function clearAllDatabaseData(): Promise<void> {
  await db.transaction(
    "rw",
    db.candidates,
    db.documents,
    db.scanHistory,
    db.meta,
    async () => {
      await db.candidates.clear();
      await db.documents.clear();
      await db.scanHistory.clear();
      await db.meta.clear();
    }
  );
}

