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
import { AvatarInitials } from "@/components/ui/avatar-initials";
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
import { formatDisplayDateTime, sanitizeExternalUrl } from "@/lib/utils";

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
      <div className="py-16 text-center space-y-3">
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
      {/* Profile Hero Header */}
      <Card className="bg-gradient-to-br from-white via-white to-blue-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/20">
        <CardContent className="p-5 sm:p-6">
          <Link
            href="/candidates"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-4"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Candidates Directory
          </Link>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <AvatarInitials
                name={candidate.fullName}
                seed={candidate.candidateId}
                size="lg"
              />
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white break-words">
                    {candidate.fullName}
                  </h1>
                  <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200/70 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800">
                    {candidate.candidateId}
                  </span>
                  <StatusBadge status={candidate.status} />
                  <ReviewStateBadge state={candidate.reviewState} />
                </div>
                <p className="text-xs text-slate-500">
                  Batch: <strong>{candidate.batchLabel}</strong> • Scanned{" "}
                  {formatDisplayDateTime(candidate.scanDate)} • OCR Confidence{" "}
                  <span className="font-mono font-semibold">
                    {candidate.ocrConfidence}%
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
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
        </CardContent>
      </Card>

      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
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
          <div className="lg:col-span-7 min-w-0 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contact &amp; Links</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="min-w-0 break-all sm:break-words">
                    {candidate.email}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Phone className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="min-w-0 break-words">{candidate.phone}</span>
                </div>
                <div className="flex items-start gap-2.5 sm:col-span-2 min-w-0">
                  <MapPin className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span className="min-w-0 break-words">{candidate.address}</span>
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1 text-xs">
                  {sanitizeExternalUrl(candidate.linkedin) && (
                    <a
                      href={sanitizeExternalUrl(candidate.linkedin) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/60 px-3 py-1 font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                    >
                      LinkedIn <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {sanitizeExternalUrl(candidate.github) && (
                    <a
                      href={sanitizeExternalUrl(candidate.github) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                    >
                      GitHub <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {sanitizeExternalUrl(candidate.portfolio) && (
                    <a
                      href={sanitizeExternalUrl(candidate.portfolio) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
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
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
                    <p className="text-[11px] text-slate-500">Education</p>
                    <p className="font-medium mt-0.5">{candidate.education}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
                    <p className="text-[11px] text-slate-500">University</p>
                    <p className="font-medium mt-0.5">{candidate.university}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
                    <p className="text-[11px] text-slate-500">Department</p>
                    <p className="font-medium mt-0.5">{candidate.department}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-medium text-slate-500 mb-1">
                    Work Experience
                  </p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300 leading-relaxed">
                    {candidate.experience}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">
                    Projects
                  </p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300 leading-relaxed">
                    {candidate.projects}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">
                    Certifications
                  </p>
                  <p className="whitespace-pre-line text-slate-700 dark:text-slate-300 leading-relaxed">
                    {candidate.certifications}
                  </p>
                </div>
                {candidate.notes && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-medium text-slate-500 mb-1">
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
          <div className="lg:col-span-5 min-w-0 space-y-6">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">
                  Original Scanned CV ({docStore?.pages.length ?? 0} Pages)
                </CardTitle>
                {docStore?.pdfDataUrl && (
                  <a
                    href={docStore.pdfDataUrl}
                    download={
                      docStore.pdfFileName || `${candidate.candidateId}.pdf`
                    }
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
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950 shadow-2xs"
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
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-100 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-700 dark:text-slate-300">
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
