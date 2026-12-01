"use client";

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Upload,
} from "lucide-react";
import { CandidateReviewEditor } from "@/components/candidates/candidate-review-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";

function ReviewWorkspaceInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedIdParam = searchParams.get("id");

  const pendingCandidates = useLiveQuery(
    () =>
      db.candidates
        .where("reviewState")
        .equals("Needs Review")
        .reverse()
        .sortBy("scanDate"),
    [],
    []
  );

  const specificCandidate = useLiveQuery(
    async () =>
      selectedIdParam
        ? db.candidates.where("candidateId").equals(selectedIdParam).first()
        : undefined,
    [selectedIdParam]
  );

  const activeCandidate = useMemo(() => {
    if (specificCandidate) return specificCandidate;
    if (pendingCandidates.length > 0) return pendingCandidates[0];
    return undefined;
  }, [pendingCandidates, specificCandidate]);

  const handleAfterApproved = () => {
    const remaining = pendingCandidates.filter(
      (c) => c.candidateId !== activeCandidate?.candidateId
    );
    if (remaining.length > 0) {
      router.replace(`/review?id=${remaining[0].candidateId}`);
    } else {
      router.replace("/review");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-amber-600" />
            Candidate Review Queue
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Verify OCR extractions side-by-side with the scanned CV before finalizing candidate records.
          </p>
        </div>

        <Badge variant="warning" className="self-start sm:self-auto px-3 py-1">
          {pendingCandidates.length} Awaiting Review
        </Badge>
      </div>

      {/* Horizontal Queue Switcher */}
      {pendingCandidates.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {pendingCandidates.map((cand) => {
            const isActive = activeCandidate?.candidateId === cand.candidateId;
            return (
              <Link
                key={cand.candidateId}
                href={`/review?id=${cand.candidateId}`}
                className={cn(
                  "shrink-0 rounded-lg border px-3 py-2 text-xs transition-colors",
                  isActive
                    ? "border-blue-600 bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100"
                    : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                )}
              >
                <div className="font-mono font-semibold">{cand.candidateId}</div>
                <div className="truncate max-w-[140px] text-slate-600 dark:text-slate-300">
                  {cand.fullName}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {activeCandidate ? (
        <CandidateReviewEditor
          candidate={activeCandidate}
          onApproved={handleAfterApproved}
        />
      ) : (
        <Card>
          <CardContent className="py-14 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-600" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                All Scanned CVs Reviewed!
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                There are no pending CVs in your review queue right now. Scan a new physical resume, upload files, or view all finalized candidates.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Button asChild>
                <Link href="/scan">
                  <Camera className="h-4 w-4" /> Scan Physical CV
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/upload">
                  <Upload className="h-4 w-4" /> Upload CVs
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/candidates">View All Candidates</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Loading review workspace...
        </div>
      }
    >
      <ReviewWorkspaceInner />
    </Suspense>
  );
}
