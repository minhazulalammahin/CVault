"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ReviewStateBadge, StatusBadge } from "@/components/ui/status-badge";
import { NOT_FOUND, parseCVText } from "@/lib/cv-parser";
import {
  bulkDeleteCandidates,
  db,
  deleteCandidateAndDocs,
  getSettings,
  saveCandidateWithDocuments,
  updateCandidateStatus,
} from "@/lib/db";
import { computeDuplicateCandidateIdSet } from "@/lib/duplicate-detection";
import { downloadCandidatesXlsx } from "@/lib/excel-export";
import { formatDisplayDate } from "@/lib/utils";
import type { CandidateRecord, CandidateStatus } from "@/types/candidate";

const STATUS_OPTIONS: CandidateStatus[] = [
  "Pending",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
];

type SortKey = "scanDate" | "fullName" | "candidateId";

export default function CandidatesPage() {
  const candidates = useLiveQuery(
    () => db.candidates.orderBy("scanDate").reverse().toArray(),
    [],
    []
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [skillFilter, setSkillFilter] = useState<string>("all");
  const [eduFilter, setEduFilter] = useState<string>("all");
  const [expFilter, setExpFilter] = useState<string>("all");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  const [sortBy, setSortBy] = useState<SortKey>("scanDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<CandidateRecord | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    technicalSkills: "",
    education: "",
    university: "",
    experience: "",
  });

  const duplicateIds = useMemo(
    () => computeDuplicateCandidateIdSet(candidates),
    [candidates]
  );

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => c.technicalSkills.forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = candidates.filter((c) => {
      if (duplicatesOnly && !duplicateIds.has(c.candidateId)) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (
        skillFilter !== "all" &&
        !c.technicalSkills.some(
          (s) => s.toLowerCase() === skillFilter.toLowerCase()
        )
      ) {
        return false;
      }

      if (eduFilter !== "all") {
        const eduLower = c.education.toLowerCase();
        if (
          eduFilter === "bachelors" &&
          !/b\.?sc|b\.?tech|bachelor|bba|b\.?a\b/i.test(eduLower)
        )
          return false;
        if (
          eduFilter === "masters" &&
          !/m\.?sc|m\.?tech|master|mba/i.test(eduLower)
        )
          return false;
        if (eduFilter === "phd" && !/ph\.?d|doctor/i.test(eduLower))
          return false;
        if (eduFilter === "diploma" && !/diploma|associate|hsc/i.test(eduLower))
          return false;
      }

      if (expFilter !== "all") {
        const yrs = c.experienceYears ?? 0;
        if (expFilter === "fresher" && yrs > 1) return false;
        if (expFilter === "mid" && (yrs <= 1 || yrs > 4)) return false;
        if (expFilter === "senior" && yrs <= 4) return false;
      }

      if (q) {
        const haystack = [
          c.candidateId,
          c.fullName,
          c.email,
          c.phone,
          c.university,
          c.department,
          ...c.technicalSkills,
          ...c.softSkills,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "fullName") {
        cmp = a.fullName.localeCompare(b.fullName);
      } else if (sortBy === "candidateId") {
        cmp = a.candidateId.localeCompare(b.candidateId);
      } else {
        cmp = new Date(a.scanDate).getTime() - new Date(b.scanDate).getTime();
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [
    candidates,
    duplicateIds,
    duplicatesOnly,
    eduFilter,
    expFilter,
    searchQuery,
    skillFilter,
    sortBy,
    sortDir,
    statusFilter,
  ]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "scanDate" ? "desc" : "asc");
    }
  };

  const toggleSelectAll = () => {
    if (
      filteredCandidates.length > 0 &&
      filteredCandidates.every((c) => selectedIds.has(c.candidateId))
    ) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCandidates.map((c) => c.candidateId)));
    }
  };

  const toggleSelectOne = (candidateId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteCandidateAndDocs(deleteTarget.candidateId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(deleteTarget.candidateId);
      return next;
    });
    setDeleteTarget(null);
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    await bulkDeleteCandidates(ids);
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
  };

  const handleBulkExport = async () => {
    const subset = candidates.filter((c) => selectedIds.has(c.candidateId));
    await downloadCandidatesXlsx(subset, "selected-candidates");
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.fullName.trim()) return;
    const settings = await getSettings();
    const rawSnippet = `${manualForm.fullName}\n${manualForm.email}\n${manualForm.phone}\nSkills: ${manualForm.technicalSkills}\nEducation: ${manualForm.education}\nUniversity: ${manualForm.university}\nExperience: ${manualForm.experience}`;
    const parsed = parseCVText(rawSnippet, {
      customTechnicalSkills: settings.customTechnicalSkills,
    });
    const nowIso = new Date().toISOString();

    await saveCandidateWithDocuments({
      candidate: {
        batchLabel: settings.defaultBatchLabel,
        fullName: manualForm.fullName.trim(),
        email: manualForm.email.trim() || NOT_FOUND,
        phone: manualForm.phone.trim() || NOT_FOUND,
        technicalSkills: manualForm.technicalSkills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        softSkills: parsed.softSkills,
        education: manualForm.education.trim() || NOT_FOUND,
        university: manualForm.university.trim() || NOT_FOUND,
        department: parsed.department,
        experience: manualForm.experience.trim() || NOT_FOUND,
        projects: NOT_FOUND,
        certifications: NOT_FOUND,
        linkedin: NOT_FOUND,
        github: NOT_FOUND,
        portfolio: NOT_FOUND,
        address: NOT_FOUND,
        status: "Pending",
        reviewState: "Approved",
        rawOcrText: rawSnippet,
        ocrConfidence: 100,
        fieldConfidence: parsed.fieldConfidence,
        uncertainFields: [],
        scanDate: nowIso,
        updatedAt: nowIso,
        sourceType: "manual",
        pageCount: 0,
      },
      pages: [],
    });

    setManualForm({
      fullName: "",
      email: "",
      phone: "",
      technicalSkills: "",
      education: "",
      university: "",
      experience: "",
    });
    setManualModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Users className="h-6 w-6 text-blue-600" />
            Candidates Directory
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {candidates.length} total candidates •{" "}
            {duplicateIds.size > 0
              ? `${duplicateIds.size} potential duplicate records flagged`
              : "Zero duplicate email or phone conflicts"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setManualModalOpen(true)}
          >
            <Plus className="h-4 w-4" /> Add Manually
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/upload">
              <Upload className="h-4 w-4" /> Upload
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/scan">
              <Camera className="h-4 w-4" /> Scan CV
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <Card>
        <CardHeader className="pb-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3.5 top-3 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, ID, email, phone, skills, university..."
                className="pl-10"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="h-10 w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Statuses</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                aria-label="Filter by technical skill"
                className="h-10 w-full sm:w-auto sm:max-w-[160px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Skills</option>
                {availableSkills.map((sk) => (
                  <option key={sk} value={sk}>
                    {sk}
                  </option>
                ))}
              </select>

              <select
                value={eduFilter}
                onChange={(e) => setEduFilter(e.target.value)}
                aria-label="Filter by education"
                className="h-10 w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Education</option>
                <option value="bachelors">Bachelor&apos;s</option>
                <option value="masters">Master&apos;s / MBA</option>
                <option value="phd">Ph.D.</option>
                <option value="diploma">Diploma / HSC</option>
              </select>

              <select
                value={expFilter}
                onChange={(e) => setExpFilter(e.target.value)}
                aria-label="Filter by experience"
                className="h-10 w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
              >
                <option value="all">All Experience</option>
                <option value="fresher">0–1 Years (Fresher)</option>
                <option value="mid">1–4 Years (Mid)</option>
                <option value="senior">4+ Years (Senior)</option>
              </select>

              {duplicateIds.size > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={duplicatesOnly ? "amber" : "outline"}
                  className="col-span-2 sm:col-span-1"
                  onClick={() => setDuplicatesOnly((v) => !v)}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Duplicates ({duplicateIds.size})
                </Button>
              )}
            </div>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-4 py-2.5">
              <span className="text-xs font-semibold text-blue-900 dark:text-blue-200 tabular-nums">
                {selectedIds.size} candidate(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleBulkExport}
                >
                  <Download className="h-3.5 w-3.5" /> Export Selected (.xlsx)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Selected
                </Button>
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent>
          {filteredCandidates.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-500">
              {candidates.length === 0
                ? "No candidates saved yet. Scan or upload a CV to get started."
                : "No candidates match your current search/filter criteria."}
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                    <tr>
                      <th className="py-3 pl-3 pr-2 w-9 rounded-tl-lg">
                        <input
                          type="checkbox"
                          aria-label="Select all filtered candidates"
                          checked={
                            filteredCandidates.length > 0 &&
                            filteredCandidates.every((c) =>
                              selectedIds.has(c.candidateId)
                            )
                          }
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300"
                        />
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort("candidateId")}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 cursor-pointer"
                        >
                          ID <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort("fullName")}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 cursor-pointer"
                        >
                          Candidate <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">Skills</th>
                      <th className="py-3 px-3">Education</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort("scanDate")}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 cursor-pointer"
                        >
                          Scan Date <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-3 pl-3 pr-3 text-right rounded-tr-lg">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredCandidates.map((cand) => {
                      const isDup = duplicateIds.has(cand.candidateId);
                      return (
                        <tr
                          key={cand.candidateId}
                          className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3.5 pl-3 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${cand.fullName}`}
                              checked={selectedIds.has(cand.candidateId)}
                              onChange={() => toggleSelectOne(cand.candidateId)}
                              className="rounded border-slate-300"
                            />
                          </td>
                          <td className="py-3.5 px-3 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                            {cand.candidateId}
                            {isDup && (
                              <span
                                title="Duplicate email or phone detected"
                                className="ml-1.5 inline-flex items-center text-amber-600"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 min-w-[220px]">
                            <div className="flex items-center gap-2.5">
                              <AvatarInitials
                                name={cand.fullName}
                                seed={cand.candidateId}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <Link
                                  href={`/candidates/${cand.candidateId}`}
                                  className="font-semibold text-slate-900 dark:text-white hover:text-blue-700 hover:underline block truncate"
                                >
                                  {cand.fullName}
                                </Link>
                                <div className="text-xs text-slate-500 truncate max-w-[200px]">
                                  {cand.email} • {cand.phone}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 max-w-[220px]">
                            <div className="flex flex-wrap gap-1">
                              {cand.technicalSkills.slice(0, 3).map((sk) => (
                                <Badge
                                  key={sk}
                                  variant="secondary"
                                  className="text-[10px] px-1.5 py-0"
                                >
                                  {sk}
                                </Badge>
                              ))}
                              {cand.technicalSkills.length > 3 && (
                                <span className="text-[11px] text-slate-500">
                                  +{cand.technicalSkills.length - 3}
                                </span>
                              )}
                              {cand.technicalSkills.length === 0 && (
                                <span className="text-xs text-slate-400">
                                  Not Found
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-xs max-w-[190px]">
                            <div className="truncate font-medium">
                              {cand.education}
                            </div>
                            <div className="truncate text-slate-500">
                              {cand.university}
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex flex-col gap-1.5 items-start">
                              <select
                                value={cand.status}
                                aria-label={`Change status for ${cand.fullName}`}
                                onChange={(e) =>
                                  updateCandidateStatus(
                                    cand.candidateId,
                                    e.target.value as CandidateStatus
                                  )
                                }
                                className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                              >
                                {STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-1">
                                <StatusBadge status={cand.status} />
                                <ReviewStateBadge state={cand.reviewState} />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                            {formatDisplayDate(cand.scanDate)}
                          </td>
                          <td className="py-3.5 pl-3 pr-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                asChild
                                size="sm"
                                variant="ghost"
                                title="View profile"
                              >
                                <Link href={`/candidates/${cand.candidateId}`}>
                                  <Eye className="h-4 w-4" />
                                </Link>
                              </Button>
                              <Button
                                asChild
                                size="sm"
                                variant="ghost"
                                title="Review / Edit"
                              >
                                <Link href={`/review?id=${cand.candidateId}`}>
                                  <Edit3 className="h-4 w-4" />
                                </Link>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="Delete candidate"
                                onClick={() => setDeleteTarget(cand)}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden space-y-3">
                {filteredCandidates.map((cand) => {
                  const isDup = duplicateIds.has(cand.candidateId);
                  return (
                    <div
                      key={cand.candidateId}
                      className="rounded-xl border border-slate-200/90 dark:border-slate-800 p-3.5 space-y-3 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            aria-label={`Select ${cand.fullName}`}
                            checked={selectedIds.has(cand.candidateId)}
                            onChange={() => toggleSelectOne(cand.candidateId)}
                            className="rounded border-slate-300"
                          />
                          <AvatarInitials
                            name={cand.fullName}
                            seed={cand.candidateId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                                {cand.candidateId}
                              </span>
                              {isDup && (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                              )}
                            </div>
                            <Link
                              href={`/candidates/${cand.candidateId}`}
                              className="font-semibold text-sm text-slate-900 dark:text-white truncate block"
                            >
                              {cand.fullName}
                            </Link>
                          </div>
                        </div>
                        <StatusBadge status={cand.status} />
                      </div>

                      <div className="text-xs text-slate-500 space-y-0.5">
                        <p className="truncate">{cand.email} • {cand.phone}</p>
                        <p className="truncate">{cand.education}</p>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {cand.technicalSkills.slice(0, 4).map((sk) => (
                          <Badge key={sk} variant="secondary" className="text-[10px]">
                            {sk}
                          </Badge>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                        <ReviewStateBadge state={cand.reviewState} />
                        <div className="flex items-center gap-1">
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/candidates/${cand.candidateId}`}>
                              View
                            </Link>
                          </Button>
                          <Button asChild size="sm" variant="secondary">
                            <Link href={`/review?id=${cand.candidateId}`}>
                              Edit
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(cand)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Single Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Candidate Record?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <strong>
                {deleteTarget?.fullName} ({deleteTarget?.candidateId})
              </strong>{" "}
              and its stored CV pages from IndexedDB. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {selectedIds.size} Selected Candidates?
            </DialogTitle>
            <DialogDescription>
              All selected candidate profiles and their scanned CV documents will be permanently deleted from local storage.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleBulkDelete}>
              Delete {selectedIds.size} Records
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Candidate Entry Dialog */}
      <Dialog open={manualModalOpen} onOpenChange={setManualModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Candidate Manually</DialogTitle>
            <DialogDescription>
              Quickly add a candidate without scanning a physical CV.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateManual} className="space-y-3">
            <Input
              required
              placeholder="Full Name *"
              value={manualForm.fullName}
              onChange={(e) =>
                setManualForm((f) => ({ ...f, fullName: e.target.value }))
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                placeholder="Email"
                value={manualForm.email}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, email: e.target.value }))
                }
              />
              <Input
                placeholder="Phone Number"
                value={manualForm.phone}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, phone: e.target.value }))
                }
              />
            </div>
            <Input
              placeholder="Technical Skills (comma separated)"
              value={manualForm.technicalSkills}
              onChange={(e) =>
                setManualForm((f) => ({
                  ...f,
                  technicalSkills: e.target.value,
                }))
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                placeholder="Education (e.g. B.Sc. in CSE)"
                value={manualForm.education}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, education: e.target.value }))
                }
              />
              <Input
                placeholder="University / Institution"
                value={manualForm.university}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, university: e.target.value }))
                }
              />
            </div>
            <Input
              placeholder="Work Experience Summary"
              value={manualForm.experience}
              onChange={(e) =>
                setManualForm((f) => ({ ...f, experience: e.target.value }))
              }
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Candidate</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
