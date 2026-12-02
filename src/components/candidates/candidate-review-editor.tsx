"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  GraduationCap,
  Link2,
  Loader2,
  RefreshCw,
  RotateCw,
  Save,
  Sparkles,
  User,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db, getSettings, updateCandidateRecord } from "@/lib/db";
import { NOT_FOUND, parseCVText } from "@/lib/cv-parser";
import { findDuplicateCandidates } from "@/lib/duplicate-detection";
import { runOcrOnImages } from "@/lib/ocr-engine";
import { cn } from "@/lib/utils";
import type {
  CandidateRecord,
  CandidateStatus,
  ExtractedFieldKey,
} from "@/types/candidate";

interface CandidateReviewEditorProps {
  candidate: CandidateRecord;
  onSaved?: (updated: CandidateRecord) => void;
  onApproved?: (updated: CandidateRecord) => void;
}

const STATUS_OPTIONS: CandidateStatus[] = [
  "Pending",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
];

export function CandidateReviewEditor({
  candidate,
  onSaved,
  onApproved,
}: CandidateReviewEditorProps) {
  const allCandidates = useLiveQuery(() => db.candidates.toArray(), [], []);
  const docStore = useLiveQuery(
    () => db.documents.where("candidateId").equals(candidate.candidateId).first(),
    [candidate.candidateId]
  );

  const [form, setForm] = useState({
    fullName: candidate.fullName,
    email: candidate.email,
    phone: candidate.phone,
    technicalSkillsText: candidate.technicalSkills.join(", "),
    softSkillsText: candidate.softSkills.join(", "),
    education: candidate.education,
    university: candidate.university,
    department: candidate.department,
    experience: candidate.experience,
    projects: candidate.projects,
    certifications: candidate.certifications,
    linkedin: candidate.linkedin,
    github: candidate.github,
    portfolio: candidate.portfolio,
    address: candidate.address,
    status: candidate.status,
    batchLabel: candidate.batchLabel,
    notes: candidate.notes || "",
    rawOcrText: candidate.rawOcrText,
  });

  useEffect(() => {
    setForm({
      fullName: candidate.fullName,
      email: candidate.email,
      phone: candidate.phone,
      technicalSkillsText: candidate.technicalSkills.join(", "),
      softSkillsText: candidate.softSkills.join(", "),
      education: candidate.education,
      university: candidate.university,
      department: candidate.department,
      experience: candidate.experience,
      projects: candidate.projects,
      certifications: candidate.certifications,
      linkedin: candidate.linkedin,
      github: candidate.github,
      portfolio: candidate.portfolio,
      address: candidate.address,
      status: candidate.status,
      batchLabel: candidate.batchLabel,
      notes: candidate.notes || "",
      rawOcrText: candidate.rawOcrText,
    });
  }, [candidate]);

  const [activePageIdx, setActivePageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [previewRot, setPreviewRot] = useState(0);
  const [showRawText, setShowRawText] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rerunningOcr, setRerunningOcr] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pages = docStore?.pages ?? [];
  const currentPage = pages[activePageIdx];

  const duplicates = useMemo(
    () =>
      findDuplicateCandidates(
        {
          id: candidate.id,
          candidateId: candidate.candidateId,
          email: form.email,
          phone: form.phone,
        },
        allCandidates
      ),
    [allCandidates, candidate.candidateId, candidate.id, form.email, form.phone]
  );

  const isFieldHighlighted = (key: ExtractedFieldKey, currentValue: string) => {
    const trimmed = currentValue.trim();
    if (!trimmed || trimmed === NOT_FOUND) return true;
    return (
      candidate.uncertainFields?.includes(key) &&
      candidate.reviewState === "Needs Review"
    );
  };

  const splitCommaList = (val: string): string[] =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.toLowerCase() !== "not found");

  const persist = async (finalize: boolean) => {
    setErrorMsg(null);
    setFeedback(null);
    if (!form.fullName.trim()) {
      setErrorMsg("Full Name is required (enter 'Not Found' if unreadable).");
      return;
    }

    setSaving(true);
    try {
      const technicalSkills = splitCommaList(form.technicalSkillsText);
      const softSkills = splitCommaList(form.softSkillsText);

      const normalizeOrNotFound = (v: string) => {
        const t = v.trim();
        return t.length > 0 ? t : NOT_FOUND;
      };

      const updated = await updateCandidateRecord(candidate.candidateId, {
        fullName: normalizeOrNotFound(form.fullName),
        email: normalizeOrNotFound(form.email),
        phone: normalizeOrNotFound(form.phone),
        technicalSkills,
        softSkills,
        education: normalizeOrNotFound(form.education),
        university: normalizeOrNotFound(form.university),
        department: normalizeOrNotFound(form.department),
        experience: normalizeOrNotFound(form.experience),
        projects: normalizeOrNotFound(form.projects),
        certifications: normalizeOrNotFound(form.certifications),
        linkedin: normalizeOrNotFound(form.linkedin),
        github: normalizeOrNotFound(form.github),
        portfolio: normalizeOrNotFound(form.portfolio),
        address: normalizeOrNotFound(form.address),
        status: form.status,
        batchLabel: form.batchLabel.trim() || "Recruitment Event",
        notes: form.notes,
        rawOcrText: form.rawOcrText,
        reviewState: finalize ? "Approved" : candidate.reviewState,
      });

      if (updated) {
        setFeedback(
          finalize
            ? `Candidate ${updated.candidateId} approved and finalized.`
            : `Draft changes saved for ${updated.candidateId}.`
        );
        if (finalize) onApproved?.(updated);
        else onSaved?.(updated);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save candidate."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReRunOcr = async () => {
    if (pages.length === 0) return;
    setRerunningOcr(true);
    setErrorMsg(null);
    try {
      const settings = await getSettings();
      const ocr = await runOcrOnImages(pages.map((p) => p.imageDataUrl));
      const parsed = parseCVText(ocr.fullText, {
        customTechnicalSkills: settings.customTechnicalSkills,
        customSoftSkills: settings.customSoftSkills,
      });
      setForm((prev) => ({
        ...prev,
        fullName: parsed.fullName,
        email: parsed.email,
        phone: parsed.phone,
        technicalSkillsText: parsed.technicalSkills.join(", "),
        softSkillsText: parsed.softSkills.join(", "),
        education: parsed.education,
        university: parsed.university,
        department: parsed.department,
        experience: parsed.experience,
        projects: parsed.projects,
        certifications: parsed.certifications,
        linkedin: parsed.linkedin,
        github: parsed.github,
        portfolio: parsed.portfolio,
        address: parsed.address,
        rawOcrText: parsed.rawText,
      }));
      setFeedback(
        `Re-ran OCR (${ocr.averageConfidence}% confidence) and refreshed fields.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Re-OCR failed.");
    } finally {
      setRerunningOcr(false);
    }
  };

  const handleReParseRawText = async () => {
    const settings = await getSettings();
    const parsed = parseCVText(form.rawOcrText, {
      customTechnicalSkills: settings.customTechnicalSkills,
      customSoftSkills: settings.customSoftSkills,
    });
    setForm((prev) => ({
      ...prev,
      fullName: parsed.fullName,
      email: parsed.email,
      phone: parsed.phone,
      technicalSkillsText: parsed.technicalSkills.join(", "),
      softSkillsText: parsed.softSkills.join(", "),
      education: parsed.education,
      university: parsed.university,
      department: parsed.department,
      experience: parsed.experience,
      projects: parsed.projects,
      certifications: parsed.certifications,
      linkedin: parsed.linkedin,
      github: parsed.github,
      portfolio: parsed.portfolio,
      address: parsed.address,
    }));
    setFeedback("Re-parsed structured fields from raw OCR text.");
  };

  const renderFieldLabel = (
    label: string,
    key: ExtractedFieldKey,
    val: string
  ) => {
    const uncertain = isFieldHighlighted(key, val);
    return (
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {uncertain && (
          <Badge variant="warning" className="text-[10px] px-1.5 py-0">
            {val.trim() === NOT_FOUND || !val.trim()
              ? "Not Found"
              : "Check OCR"}
          </Badge>
        )}
      </div>
    );
  };

  const highlightClass = (key: ExtractedFieldKey, val: string) =>
    isFieldHighlighted(key, val)
      ? "border-amber-300 bg-amber-50/45 dark:border-amber-700/70 dark:bg-amber-950/20"
      : "";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Original Scanned CV Viewer */}
      <Card className="xl:col-span-5 xl:sticky xl:top-20">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800 flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3.5">
          <div>
            <CardTitle className="text-sm flex items-center gap-2">
              <Eye className="h-4 w-4 text-blue-600" />
              Original Scanned CV
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {pages.length > 0
                ? `Page ${activePageIdx + 1} of ${pages.length} • OCR ${candidate.ocrConfidence}%`
                : "No document image attached"}
            </p>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
              title="Zoom out"
              className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] font-mono px-1.5 text-slate-600 dark:text-slate-300 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(1)))}
              title="Zoom in"
              className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewRot((r) => (r + 90) % 360)}
              title="Rotate view"
              className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-3.5">
          <div className="relative h-[320px] sm:h-[460px] xl:h-[520px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950 flex items-center justify-center p-3">
            {currentPage ? (
              <img
                src={currentPage.imageDataUrl}
                alt={`Scanned CV page ${activePageIdx + 1}`}
                style={{
                  transform: `scale(${zoom}) rotate(${previewRot}deg)`,
                  transformOrigin: "center center",
                }}
                className="max-h-full max-w-full object-contain rounded-lg shadow-sm transition-transform duration-150"
              />
            ) : (
              <div className="text-center text-sm text-slate-500">
                <FileText className="h-10 w-10 mx-auto mb-2 opacity-40" />
                No preview image available
              </div>
            )}
          </div>

          {pages.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={activePageIdx === 0}
                onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>
              <div className="flex min-w-0 flex-1 justify-center gap-1.5 overflow-x-auto py-1">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePageIdx(idx)}
                    className={cn(
                      "shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                      idx === activePageIdx
                        ? "bg-blue-700 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    )}
                  >
                    Page {idx + 1}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={activePageIdx >= pages.length - 1}
                onClick={() =>
                  setActivePageIdx((i) => Math.min(pages.length - 1, i + 1))
                }
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReRunOcr}
              disabled={rerunningOcr || pages.length === 0}
            >
              {rerunningOcr ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Re-Run OCR
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowRawText((v) => !v)}
            >
              <FileText className="h-3.5 w-3.5" />
              {showRawText ? "Hide Raw OCR Text" : "Inspect Raw OCR Text"}
            </Button>
          </div>

          {showRawText && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Original Extracted Text (Preserved)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleReParseRawText}
                >
                  <Sparkles className="h-3 w-3" /> Re-Parse Fields
                </Button>
              </div>
              <Textarea
                rows={7}
                value={form.rawOcrText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, rawOcrText: e.target.value }))
                }
                className="font-mono text-xs"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right: Structured Editable Candidate Profile Form */}
      <Card className="xl:col-span-7">
        <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="font-mono text-base">
                  {candidate.candidateId}
                </CardTitle>
                <Badge
                  variant={
                    candidate.reviewState === "Approved" ? "success" : "warning"
                  }
                >
                  {candidate.reviewState}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Verify fields highlighted in amber before approving this candidate into your exportable directory.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Pipeline Status:
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as CandidateStatus,
                  }))
                }
                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-6">
          {duplicates.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-800 dark:bg-amber-950/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Possible Duplicate Candidate Detected
                </p>
                <ul className="space-y-0.5">
                  {duplicates.map((dup) => (
                    <li key={dup.candidate.candidateId}>
                      Matches{" "}
                      <Link
                        href={`/candidates/${dup.candidate.candidateId}`}
                        className="underline font-semibold"
                      >
                        {dup.candidate.candidateId} ({dup.candidate.fullName})
                      </Link>{" "}
                      by {dup.matchedBy.join(" & ")}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {feedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/50 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </div>
          )}

          {/* Section 1: Identity & Contact */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-blue-600" /> Identity &amp; Contact
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {renderFieldLabel("1. Full Name", "fullName", form.fullName)}
                <Input
                  value={form.fullName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, fullName: e.target.value }))
                  }
                  className={highlightClass("fullName", form.fullName)}
                />
              </div>

              <div>
                {renderFieldLabel("2. Email Address", "email", form.email)}
                <Input
                  value={form.email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                  className={highlightClass("email", form.email)}
                />
              </div>

              <div>
                {renderFieldLabel("3. Phone Number", "phone", form.phone)}
                <Input
                  value={form.phone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, phone: e.target.value }))
                  }
                  className={highlightClass("phone", form.phone)}
                />
              </div>

              <div>
                {renderFieldLabel("15. Address", "address", form.address)}
                <Input
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                  className={highlightClass("address", form.address)}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Skills */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" /> Skills &amp; Competencies
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {renderFieldLabel(
                  "4. Technical Skills (comma separated)",
                  "technicalSkills",
                  form.technicalSkillsText
                )}
                <Textarea
                  rows={2}
                  value={form.technicalSkillsText}
                  placeholder="React, Python, SQL..."
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      technicalSkillsText: e.target.value,
                    }))
                  }
                  className={highlightClass(
                    "technicalSkills",
                    form.technicalSkillsText
                  )}
                />
              </div>

              <div>
                {renderFieldLabel(
                  "5. Soft Skills (comma separated)",
                  "softSkills",
                  form.softSkillsText
                )}
                <Textarea
                  rows={2}
                  value={form.softSkillsText}
                  placeholder="Communication, Leadership..."
                  onChange={(e) =>
                    setForm((f) => ({ ...f, softSkillsText: e.target.value }))
                  }
                  className={highlightClass("softSkills", form.softSkillsText)}
                />
              </div>
            </div>
          </div>

          {/* Section 3: Academic Background */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-blue-600" /> Education
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                {renderFieldLabel(
                  "6. Educational Qualification",
                  "education",
                  form.education
                )}
                <Input
                  value={form.education}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, education: e.target.value }))
                  }
                  className={highlightClass("education", form.education)}
                />
              </div>

              <div>
                {renderFieldLabel(
                  "7. University / Institution",
                  "university",
                  form.university
                )}
                <Input
                  value={form.university}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, university: e.target.value }))
                  }
                  className={highlightClass("university", form.university)}
                />
              </div>

              <div>
                {renderFieldLabel(
                  "8. Department / Major",
                  "department",
                  form.department
                )}
                <Input
                  value={form.department}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, department: e.target.value }))
                  }
                  className={highlightClass("department", form.department)}
                />
              </div>
            </div>
          </div>

          {/* Section 4: Experience, Projects & Certifications */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-blue-600" /> Experience &amp; Achievements
            </h4>
            <div>
              {renderFieldLabel(
                "9. Work Experience",
                "experience",
                form.experience
              )}
              <Textarea
                rows={3}
                value={form.experience}
                onChange={(e) =>
                  setForm((f) => ({ ...f, experience: e.target.value }))
                }
                className={highlightClass("experience", form.experience)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {renderFieldLabel("10. Projects", "projects", form.projects)}
                <Textarea
                  rows={2}
                  value={form.projects}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, projects: e.target.value }))
                  }
                  className={highlightClass("projects", form.projects)}
                />
              </div>

              <div>
                {renderFieldLabel(
                  "11. Certifications",
                  "certifications",
                  form.certifications
                )}
                <Textarea
                  rows={2}
                  value={form.certifications}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, certifications: e.target.value }))
                  }
                  className={highlightClass(
                    "certifications",
                    form.certifications
                  )}
                />
              </div>
            </div>
          </div>

          {/* Section 5: Online Profiles & Notes */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-blue-600" /> Profiles &amp; Event Notes
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                {renderFieldLabel(
                  "12. LinkedIn Profile",
                  "linkedin",
                  form.linkedin
                )}
                <Input
                  value={form.linkedin}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, linkedin: e.target.value }))
                  }
                  className={highlightClass("linkedin", form.linkedin)}
                />
              </div>

              <div>
                {renderFieldLabel("13. GitHub Profile", "github", form.github)}
                <Input
                  value={form.github}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, github: e.target.value }))
                  }
                  className={highlightClass("github", form.github)}
                />
              </div>

              <div>
                {renderFieldLabel(
                  "14. Portfolio Website",
                  "portfolio",
                  form.portfolio
                )}
                <Input
                  value={form.portfolio}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, portfolio: e.target.value }))
                  }
                  className={highlightClass("portfolio", form.portfolio)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Recruitment Batch / Event Label
                </label>
                <Input
                  value={form.batchLabel}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, batchLabel: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Interviewer / Recruiter Notes
                </label>
                <Input
                  value={form.notes}
                  placeholder="Optional evaluation notes..."
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => persist(false)}
            >
              <Save className="h-4 w-4" /> Save Draft
            </Button>

            <Button
              type="button"
              variant="success"
              disabled={saving}
              onClick={() => persist(true)}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Approve &amp; Finalize Candidate
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
