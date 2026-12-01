"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
  Trash2,
} from "lucide-react";
import { CandidateReviewEditor } from "@/components/candidates/candidate-review-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReviewStateBadge, StatusBadge } from "@/components/ui/status-badge";
import { db, deleteCandidateAndDocs } from "@/lib/db";
import { findDuplicateCandidates } from "@/lib/duplicate-detection";
import { downloadCandidatesXlsx } from "@/lib/excel-export";
import { formatDisplayDateTime } from "@/lib/utils";

export default function CandidateDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const candidateId = decodeURIComponent(params.id || "");

  const candidate = useLiveQuery(
    () => db.candidates.where("candidateId").equals(candidateId).first(),
    [candidateId]
  );
  const docStore = useLiveQuery(
    () => db.documents.where("candidateId").equals(candidateId).first(),
    [candidateId]
  );
  const allCandidates = useLiveQuery(() => db.candidates.toArray(), [], []);

  const [editMode, setEditMode] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const duplicates = useMemo(() => {
    if (!candidate) return [];
    return findDuplicateCandidates(candidate, allCandidates);
  }, [allCandidates, candidate]);

  const handleDelete = async () => {
    if (!candidate) return;
    await deleteCandidateAndDocs(candidate.candidateId);
    setDeleteDialogOpen(false);
    router.push("/candidates");
  };

  if (candidate === undefined) {
    return (
      <div className="py-14 text-center space-y-3">
        <p className="text-sm text-slate-500">
          Loading candidate profile for <strong>{candidateId}</strong>...
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/candidates">Back to Candidates</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/candidates"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Candidates
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {candidate.fullName}
            </h1>
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200">
              {candidate.candidateId}
            </span>
            <StatusBadge status={candidate.status} />
            <ReviewStateBadge state={candidate.reviewState} />
          </div>
          <p className="text-xs text-slate-500">
            Batch: {candidate.batchLabel} • Scanned{" "}
            {formatDisplayDateTime(candidate.scanDate)} • OCR Confidence{" "}
            {candidate.ocrConfidence}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditMode((v) => !v)}
          >
            <Edit3 className="h-4 w-4" />
            {editMode ? "View Profile" : "Edit Candidate"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCandidatesXlsx([candidate], candidate.candidateId)
            }
          >
            <Download className="h-4 w-4" /> Export Excel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
        </div>
      </div>

      {duplicates.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Duplicate detected:{" "}
            {duplicates.map((d, i) => (
              <React.Fragment key={d.candidate.candidateId}>
                {i > 0 && ", "}
                <Link
                  href={`/candidates/${d.candidate.candidateId}`}
                  className="underline font-semibold"
                >
                  {d.candidate.candidateId} ({d.candidate.fullName})
                </Link>{" "}
                ({d.matchedBy.join(" & ")})
              </React.Fragment>
            ))}
          </span>
        </div>
      )}

      {editMode ? (
        <CandidateReviewEditor
          candidate={candidate}
          onSaved={() => setEditMode(false)}
          onApproved={() => setEditMode(false)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Structured Profile Details */}
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contact &amp; Links</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="truncate">{candidate.email}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                  <span>{candidate.phone}</span>
                </div>
                <div className="flex items-center gap-2.5 sm:col-span-2">
                  <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
                  <span>{candidate.address}</span>
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1 text-xs">
                  {candidate.linkedin !== "Not Found" && (
                    <a
                      href={candidate.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      LinkedIn <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {candidate.github !== "Not Found" && (
                    <a
                      href={candidate.github}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      GitHub <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {candidate.portfolio !== "Not Found" && (
                    <a
                      href={candidate.portfolio}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      Portfolio <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Skills</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">
                    Technical Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {candidate.technicalSkills.length > 0 ? (
                      candidate.technicalSkills.map((sk) => (
                        <Badge key={sk} variant="default">
                          {sk}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Not Found</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">
                    Soft Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {candidate.softSkills.length > 0 ? (
                      candidate.softSkills.map((sk) => (
                        <Badge key={sk} variant="secondary">
                          {sk}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Not Found</span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Education &amp; Experience
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs text-slate-500">Education</p>
                    <p className="font-medium mt-0.5">{candidate.education}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">University</p>
                    <p className="font-medium mt-0.5">{candidate.university}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Department</p>
                    <p className="font-medium mt-0.5">{candidate.department}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs text-slate-500 mb-1">Work Experience</p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                    {candidate.experience}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">Projects</p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                    {candidate.projects}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">Certifications</p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                    {candidate.certifications}
                  </p>
                </div>
                {candidate.notes && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 mb-1">
                      Recruiter Notes
                    </p>
                    <p className="text-slate-700 dark:text-slate-300">
                      {candidate.notes}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Original Scanned Documents + Raw OCR */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">
                  Original Scanned CV ({docStore?.pages.length ?? 0} Pages)
                </CardTitle>
                {docStore?.pdfDataUrl && (
                  <a
                    href={docStore.pdfDataUrl}
                    download={docStore.pdfFileName || `${candidate.candidateId}.pdf`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <FileText className="h-3.5 w-3.5" /> Download PDF
                  </a>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {docStore && docStore.pages.length > 0 ? (
                  docStore.pages.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950"
                    >
                      <img
                        src={p.imageDataUrl}
                        alt={`CV page ${p.pageNumber}`}
                        className="w-full h-auto object-contain"
                      />
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No scanned image pages attached to this record.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Preserved Raw OCR Text
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-100 dark:bg-slate-950 p-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {candidate.rawOcrText || "No OCR text recorded."}
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Candidate {candidate.candidateId}?</DialogTitle>
            <DialogDescription>
              This permanently removes {candidate.fullName} and all scanned pages from IndexedDB.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

