import { normalizeEmail, normalizePhone } from "@/lib/utils";
import type { CandidateRecord } from "@/types/candidate";

export interface DuplicateMatch {
  candidate: CandidateRecord;
  matchedBy: ("email" | "phone")[];
}

export function findDuplicateCandidates(
  target: { email?: string; phone?: string; candidateId?: string; id?: number },
  allCandidates: CandidateRecord[]
): DuplicateMatch[] {
  const targetEmail = normalizeEmail(target.email || "");
  const targetPhone = normalizePhone(target.phone || "");

  if (!targetEmail && !targetPhone) return [];

  const matches: DuplicateMatch[] = [];

  for (const cand of allCandidates) {
    if (target.id !== undefined && cand.id === target.id) continue;
    if (target.candidateId && cand.candidateId === target.candidateId) continue;

    const matchedBy: ("email" | "phone")[] = [];
    const candEmail = normalizeEmail(cand.email);
    const candPhone = normalizePhone(cand.phone);

    if (targetEmail && candEmail && targetEmail === candEmail) {
      matchedBy.push("email");
    }
    if (targetPhone && candPhone && targetPhone === candPhone) {
      matchedBy.push("phone");
    }

    if (matchedBy.length > 0) {
      matches.push({ candidate: cand, matchedBy });
    }
  }

  return matches;
}

export function computeDuplicateCandidateIdSet(
  allCandidates: CandidateRecord[]
): Set<string> {
  const emailMap = new Map<string, string[]>();
  const phoneMap = new Map<string, string[]>();

  for (const c of allCandidates) {
    const e = normalizeEmail(c.email);
    const p = normalizePhone(c.phone);
    if (e) {
      emailMap.set(e, [...(emailMap.get(e) || []), c.candidateId]);
    }
    if (p) {
      phoneMap.set(p, [...(phoneMap.get(p) || []), c.candidateId]);
    }
  }

  const dupIds = new Set<string>();
  for (const ids of emailMap.values()) {
    if (ids.length > 1) ids.forEach((id) => dupIds.add(id));
  }
  for (const ids of phoneMap.values()) {
    if (ids.length > 1) ids.forEach((id) => dupIds.add(id));
  }
  return dupIds;
}

