import {
  DEFAULT_SOFT_SKILLS,
  DEFAULT_TECHNICAL_SKILLS,
  SKILL_ALIASES,
} from "@/lib/skills-dictionary";
import type {
  ExtractedFieldKey,
  FieldConfidence,
  ParsedCVResult,
} from "@/types/candidate";

export const NOT_FOUND = "Not Found";

const SECTION_HEADERS: Record<string, RegExp> = {
  summary:
    /^(?:summary|profile|objective|career\s+objective|about\s+me|professional\s+summary|executive\s+summary|career\s+summary)\b/i,
  skills:
    /^(?:skills|technical\s+skills|technical\s+proficiencies|core\s+competencies|key\s+skills|competencies|technologies|tech\s+stack|tools\s*&\s*technologies|area\s+of\s+expertise|expertise)\b/i,
  softSkills:
    /^(?:soft\s+skills|interpersonal\s+skills|personal\s+skills|strengths|core\s+strengths)\b/i,
  experience:
    /^(?:experience|work\s+experience|professional\s+experience|work\s*&\s*experience|employment\s+history|employment|career\s+history|work\s+history|internship|internships)\b/i,
  education:
    /^(?:education|academic\s+background|educational\s+qualification[s]?|academic\s+qualification[s]?|academic\s+credentials|qualifications)\b/i,
  projects:
    /^(?:projects|key\s+projects|academic\s+projects|personal\s+projects|notable\s+projects|selected\s+projects)\b/i,
  certifications:
    /^(?:certifications|certificates|licenses\s*&\s*certifications|courses\s*&\s*certifications|training|awards\s*&\s*certifications)\b/i,
  languages: /^(?:languages|spoken\s+languages)\b/i,
  references: /^(?:references|referees)\b/i,
  contact: /^(?:contact|contact\s+details|contact\s+info|personal\s+details|personal\s+info|personal\s+information)\b/i,
  other:
    /^(?:hobbies|interests|extracurricular\s+activities|volunteer(?:\s+experience)?|publications|honors\s*&\s*awards|achievements|declaration)\b/i,
};

const STOP_NAME_WORDS = new Set([
  "resume",
  "curriculum",
  "vitae",
  "cv",
  "profile",
  "summary",
  "contact",
  "phone",
  "email",
  "address",
  "linkedin",
  "github",
  "portfolio",
  "experience",
  "education",
  "skills",
  "objective",
  "application",
  "page",
  "confidential",
  "references",
  "declaration",
  "career",
]);

const COMPANY_OR_INSTITUTION_WORDS = new Set([
  "ltd",
  "limited",
  "inc",
  "llc",
  "pvt",
  "corp",
  "corporation",
  "company",
  "technologies",
  "technology",
  "solutions",
  "systems",
  "enterprises",
  "group",
  "bank",
  "studio",
  "agency",
  "labs",
  "consultancy",
  "foundation",
  "university",
  "college",
  "institute",
  "school",
  "academy",
  "polytechnic",
]);

const ROLE_TITLE_WORDS = new Set([
  "engineer",
  "developer",
  "designer",
  "manager",
  "analyst",
  "intern",
  "accountant",
  "consultant",
  "architect",
  "coordinator",
  "specialist",
  "officer",
  "executive",
  "associate",
  "administrator",
  "director",
  "lead",
  "assistant",
  "scientist",
  "technician",
  "trainee",
]);

const KNOWN_UNIVERSITY_ACRONYMS = new Set([
  "BUET",
  "KUET",
  "RUET",
  "CUET",
  "SUST",
  "IUT",
  "NSU",
  "BRACU",
  "AIUB",
  "EWU",
  "UIU",
  "DIU",
  "MIT",
  "DU",
]);

function normalizeLine(line: string): string {
  return line
    .replace(/\u00A0/g, " ")
    .replace(/[•●▪▫‣◦]/g, " | ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Collapses decorative letter-spaced headings like "E X P E R I E N C E" -> "EXPERIENCE" */
function collapseSpacedHeading(text: string): string {
  const trimmed = text.trim();
  if (
    !/^(?:[A-Za-z]\s+){3,}[A-Za-z](?:\s{2,}(?:[A-Za-z]\s+){2,}[A-Za-z])*$/.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return trimmed
    .split(/\s{2,}/)
    .map((word) => word.replace(/\s+/g, ""))
    .join(" ");
}

/**
 * Splits two-column OCR text (produced with preserve_interword_spaces) into
 * top header lines, followed by left column lines, followed by right column lines.
 */
function decolumnizeOcrLines(rawLines: string[]): string[] {
  const splitRows: { idx: number; left: string; right: string }[] = [];
  rawLines.forEach((raw, idx) => {
    const cleaned = raw.replace(/\u00A0/g, " ").trim();
    // Skip decorative letter-spaced headings (e.g. "W O R K   E X P E R I E N C E") from column splitting
    if (/^(?:[A-Za-z]\s+){3,}[A-Za-z]/.test(cleaned)) return;
    const gapMatch = cleaned.match(/^(\S.*?\S)\s{5,}(\S.*)$/);
    if (gapMatch) {
      splitRows.push({
        idx,
        left: gapMatch[1].trim(),
        right: gapMatch[2].trim(),
      });
    }
  });

  if (splitRows.length < 4) {
    return rawLines.map((l) => normalizeLine(collapseSpacedHeading(l))).filter(Boolean);
  }

  const splitMap = new Map(splitRows.map((r) => [r.idx, r]));
  const firstSplitIdx = splitRows[0].idx;
  const topLines: string[] = [];
  const leftLines: string[] = [];
  const rightLines: string[] = [];

  rawLines.forEach((raw, idx) => {
    const pair = splitMap.get(idx);
    if (pair) {
      leftLines.push(normalizeLine(collapseSpacedHeading(pair.left)));
      rightLines.push(normalizeLine(collapseSpacedHeading(pair.right)));
    } else {
      const norm = normalizeLine(collapseSpacedHeading(raw));
      if (!norm) return;
      if (idx < firstSplitIdx) {
        topLines.push(norm);
      } else {
        leftLines.push(norm);
      }
    }
  });

  return [...topLines, ...leftLines, ...rightLines].filter(Boolean);
}

function splitSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = { header: [] };
  let current = "header";

  for (const rawLine of lines) {
    const clean = rawLine.trim();
    if (!clean) continue;

    // Strip common decorative punctuation around headings and collapse spaced letters
    const stripped = clean.replace(/^[:\-_*#\s]+|[:\-_*#\s]+$/g, "");
    const headingCandidate = collapseSpacedHeading(stripped);
    let matchedSection: string | null = null;

    if (headingCandidate.length <= 48) {
      for (const [sectionKey, regex] of Object.entries(SECTION_HEADERS)) {
        if (regex.test(headingCandidate)) {
          matchedSection = sectionKey;
          break;
        }
      }
    }

    if (matchedSection) {
      current = matchedSection;
      if (!sections[current]) sections[current] = [];
      const colonIdx = clean.indexOf(":");
      if (colonIdx > -1 && colonIdx < clean.length - 2) {
        const afterColon = clean.slice(colonIdx + 1).trim();
        if (afterColon.length > 0) {
          sections[current].push(afterColon);
        }
      }
    } else {
      if (!sections[current]) sections[current] = [];
      sections[current].push(clean);
    }
  }

  return sections;
}

function extractEmail(text: string): { value: string; confidence: FieldConfidence } {
  const normalized = text
    .replace(/\s*@\s*/g, "@")
    .replace(/([a-zA-Z0-9_%+-])\s*\.\s*([a-zA-Z0-9_%+-]+(?:\s*\.\s*[a-zA-Z0-9_%+-]+)*@)/g, (_, a, b) => `${a}.${b.replace(/\s*\.\s*/g, ".")}`)
    .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+)\s*\.\s*([a-zA-Z]{2,})/g, "$1.$2");

  const matches =
    normalized.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) ||
    [];

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const lower = m.toLowerCase();
    if (/\.(png|jpg|jpeg|svg|pdf|webp)$/i.test(lower)) continue;
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(lower);
    }
  }

  if (unique.length === 0) return { value: NOT_FOUND, confidence: "missing" };
  return { value: unique.join(", "), confidence: "high" };
}

function extractPhone(text: string): { value: string; confidence: FieldConfidence } {
  const phoneRegex =
    /(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,6}(?:[\s.-]?\d{2,4})?/g;

  const candidates = text.match(phoneRegex) || [];
  const unique: string[] = [];
  const seenNormalized = new Set<string>();

  for (const raw of candidates) {
    const cleaned = raw.replace(/^[:\-\s]+|[:\-\s]+$/g, "").trim();
    const digitsOnly = cleaned.replace(/\D/g, "");
    if (digitsOnly.length < 9 || digitsOnly.length > 15) continue;
    // Reject year ranges (2020-2024) or date pairs
    if (/^(?:19|20)\d{2}[\s.\-/]*(?:19|20)\d{2}$/.test(cleaned)) continue;
    if (/^\d{1,2}[/-]\d{4}/.test(cleaned)) continue;

    if (
      cleaned.startsWith("+") ||
      cleaned.startsWith("00") ||
      /^01[3-9]\d{8}$/.test(digitsOnly) ||
      digitsOnly.length >= 10
    ) {
      const normKey = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
      if (!seenNormalized.has(normKey)) {
        seenNormalized.add(normKey);
        unique.push(cleaned);
      }
    }
  }

  if (unique.length === 0) return { value: NOT_FOUND, confidence: "missing" };
  return { value: unique.join(", "), confidence: "high" };
}

function extractUrls(text: string): {
  linkedin: { value: string; confidence: FieldConfidence };
  github: { value: string; confidence: FieldConfidence };
  portfolio: { value: string; confidence: FieldConfidence };
} {
  const fixedText = text.replace(/https?:\/\/\s+/gi, "https://");

  const linkedinMatch = fixedText.match(
    /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[A-Za-z0-9_.-]+(?:\/)?/i
  );
  const githubMatch = fixedText.match(
    /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+(?:\/)?/i
  );

  const genericUrlMatches =
    fixedText.match(
      /(?:https?:\/\/)?(?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s,;|)]*)?/g
    ) || [];

  let portfolioUrl = NOT_FOUND;
  for (const candidate of genericUrlMatches) {
    const lower = candidate.toLowerCase();
    if (
      lower.includes("linkedin.com") ||
      lower.includes("github.com") ||
      lower.includes("@") ||
      lower.includes("gmail.com") ||
      lower.includes("yahoo.com") ||
      lower.includes("outlook.com") ||
      lower.includes("hotmail.com")
    ) {
      continue;
    }
    if (
      /^https?:\/\//i.test(candidate) ||
      /^www\./i.test(candidate) ||
      /\.(dev|io|me|app|tech|design|site|online|xyz|com|org|net)(?:\/|$)/i.test(
        lower
      )
    ) {
      if (/\.(js|ts|py|net|css|html|json|pdf|png|jpg)$/i.test(lower)) continue;
      if (
        lower === "next.js" ||
        lower === "node.js" ||
        lower === "vue.js" ||
        lower === "react.js" ||
        lower === "express.js" ||
        lower === "asp.net" ||
        lower === ".net"
      ) {
        continue;
      }
      portfolioUrl = /^https?:\/\//i.test(candidate)
        ? candidate
        : `https://${candidate}`;
      break;
    }
  }

  const normalizeSocial = (m: RegExpMatchArray | null) =>
    m
      ? /^https?:\/\//i.test(m[0])
        ? m[0]
        : `https://${m[0]}`
      : NOT_FOUND;

  const linkedinVal = normalizeSocial(linkedinMatch);
  const githubVal = normalizeSocial(githubMatch);

  return {
    linkedin: {
      value: linkedinVal,
      confidence: linkedinVal === NOT_FOUND ? "missing" : "high",
    },
    github: {
      value: githubVal,
      confidence: githubVal === NOT_FOUND ? "missing" : "high",
    },
    portfolio: {
      value: portfolioUrl,
      confidence: portfolioUrl === NOT_FOUND ? "missing" : "medium",
    },
  };
}

function toDisplayName(words: string[]): string {
  const allCaps = words.every((w) => w === w.toUpperCase() && /[A-Z]/.test(w));
  if (!allCaps) return words.join(" ");
  return words
    .map((w) =>
      w.length <= 2 && w.endsWith(".")
        ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    )
    .join(" ");
}

function extractFullName(
  lines: string[],
  sections: Record<string, string[]>,
  email: string
): { value: string; confidence: FieldConfidence } {
  const emailLocal =
    email !== NOT_FOUND ? email.split(",")[0].split("@")[0].toLowerCase() : "";

  // 1. Explicit label like "Name: John Doe" or "Full Name: Md. Tanvir Ahmed"
  for (const line of lines.slice(0, 15)) {
    const labelMatch = line.match(
      /^(?:full\s+name|candidate\s+name|name)\s*[:\-]\s*(.+)$/i
    );
    if (labelMatch) {
      const candidate = labelMatch[1].split("|")[0].trim();
      const lowerTokens = candidate
        .toLowerCase()
        .split(/\s+/)
        .map((w) => w.replace(/[^a-z]/g, ""));
      if (
        candidate.length >= 2 &&
        candidate.length <= 60 &&
        !lowerTokens.some((w) => COMPANY_OR_INSTITUTION_WORDS.has(w))
      ) {
        return { value: candidate, confidence: "high" };
      }
    }
  }

  // 2. Search top header lines (never search inside references/experience/education)
  const headerCandidates = (sections.header?.length ? sections.header : lines).slice(
    0,
    10
  );

  for (const raw of headerCandidates) {
    // Split on pipe, em-dash, en-dash, or " - " (separating "Name — Senior Developer")
    const primarySegment = normalizeLine(raw)
      .split(/\s*(?:\||—|–|\s-\s)\s*/)[0]
      .trim();
    if (!primarySegment || primarySegment.length < 3 || primarySegment.length > 55)
      continue;
    if (/@|http|www\.|\d{3,}|linkedin|github/i.test(primarySegment)) continue;

    // Strip trailing role title words if glued on same line ("Nafisa Rahman Software Engineer")
    const words = primarySegment.split(/\s+/).filter(Boolean);
    while (
      words.length > 2 &&
      ROLE_TITLE_WORDS.has(words[words.length - 1].toLowerCase().replace(/[^a-z]/g, ""))
    ) {
      words.pop();
    }
    // Also strip trailing "Senior" / "Junior" if left dangling after role removal
    if (
      words.length > 2 &&
      /^(?:senior|junior|sr|jr|lead|associate|chief)$/i.test(
        words[words.length - 1].replace(/\./g, "")
      )
    ) {
      words.pop();
    }

    if (words.length < 2 || words.length > 5) continue;

    const lowerWords = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, ""));
    if (lowerWords.some((w) => STOP_NAME_WORDS.has(w))) continue;
    if (lowerWords.some((w) => COMPANY_OR_INSTITUTION_WORDS.has(w))) continue;
    // Reject if the entire phrase looks like a job title (e.g. "Senior Software Engineer")
    if (lowerWords.some((w) => ROLE_TITLE_WORDS.has(w))) continue;

    const looksLikeName = words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w));
    if (!looksLikeName) continue;

    const emailMatchesName =
      emailLocal.length > 2 &&
      lowerWords.some((w) => w.length >= 3 && emailLocal.includes(w));

    return {
      value: toDisplayName(words),
      confidence: emailMatchesName ? "high" : "medium",
    };
  }

  return { value: NOT_FOUND, confidence: "missing" };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const GENERIC_SKILL_NOISE = new Set([
  "skills",
  "technical skills",
  "soft skills",
  "languages",
  "frameworks",
  "databases",
  "tools",
  "libraries",
  "platforms",
  "other",
  "others",
  "basic",
  "intermediate",
  "advanced",
  "proficient",
  "beginner",
  "expert",
  "none",
  "n/a",
]);

function extractExplicitSectionTokens(sectionLines: string[] | undefined): string[] {
  if (!sectionLines || sectionLines.length === 0) return [];
  const results: string[] = [];
  for (const line of sectionLines) {
    // Strip category prefix like "Languages: Python, Go"
    const withoutPrefix = line.includes(":")
      ? line.slice(line.indexOf(":") + 1)
      : line;
    const tokens = withoutPrefix.split(/[,|;]+/);
    for (const raw of tokens) {
      const tok = raw.replace(/^[\s\-_*•]+|[\s\-_*•.]+$/g, "").trim();
      if (!tok || tok.length < 2 || tok.length > 28) continue;
      if (/\d{4}|@|http/i.test(tok)) continue;
      const words = tok.split(/\s+/);
      if (words.length > 3) continue;
      if (GENERIC_SKILL_NOISE.has(tok.toLowerCase())) continue;
      results.push(tok);
    }
  }
  return results;
}

function extractSkills(
  text: string,
  sections: Record<string, string[]>,
  customTechSkills: string[] = [],
  customSoftSkills: string[] = []
): {
  technicalSkills: string[];
  softSkills: string[];
  techConfidence: FieldConfidence;
  softConfidence: FieldConfidence;
} {
  const techDict = Array.from(
    new Set([...DEFAULT_TECHNICAL_SKILLS, ...customTechSkills])
  );
  const softDict = Array.from(
    new Set([...DEFAULT_SOFT_SKILLS, ...customSoftSkills])
  );

  // Exclude references/other noise from global skill scan where possible
  const searchBlob = [
    ...(sections.skills || []),
    ...(sections.experience || []),
    ...(sections.projects || []),
    ...(sections.summary || []),
    text,
  ].join("\n");

  const foundTech = new Set<string>();
  const foundSoft = new Set<string>();

  for (const skill of techDict) {
    const escaped = escapeRegex(skill);
    const pattern = new RegExp(`(?:^|[^A-Za-z0-9_])${escaped}(?=$|[^A-Za-z0-9_])`, "i");
    if (pattern.test(searchBlob)) {
      const canonical = SKILL_ALIASES[skill.toLowerCase()] || skill;
      foundTech.add(canonical);
    }
  }

  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const pattern = new RegExp(
      `(?:^|[^A-Za-z0-9_])${escapeRegex(alias)}(?=$|[^A-Za-z0-9_])`,
      "i"
    );
    if (pattern.test(searchBlob)) {
      foundTech.add(canonical);
    }
  }

  for (const soft of softDict) {
    const pattern = new RegExp(`\\b${escapeRegex(soft)}\\b`, "i");
    if (pattern.test(text)) {
      foundSoft.add(soft);
    }
  }

  // Add explicit short skill tokens listed directly in a Skills / Soft Skills section
  const lowerTechSet = new Set(Array.from(foundTech).map((s) => s.toLowerCase()));
  const lowerSoftDictSet = new Set(softDict.map((s) => s.toLowerCase()));

  for (const tok of extractExplicitSectionTokens(sections.skills)) {
    const lower = tok.toLowerCase();
    const canonical = SKILL_ALIASES[lower] || tok;
    if (lowerSoftDictSet.has(lower)) {
      foundSoft.add(canonical);
    } else if (!lowerTechSet.has(canonical.toLowerCase())) {
      foundTech.add(canonical);
      lowerTechSet.add(canonical.toLowerCase());
    }
  }

  for (const tok of extractExplicitSectionTokens(sections.softSkills)) {
    if (!Array.from(foundSoft).some((s) => s.toLowerCase() === tok.toLowerCase())) {
      foundSoft.add(tok);
    }
  }

  const technicalSkills = Array.from(foundTech);
  const softSkills = Array.from(foundSoft);

  return {
    technicalSkills,
    softSkills,
    techConfidence:
      technicalSkills.length >= 3
        ? "high"
        : technicalSkills.length > 0
          ? "medium"
          : "missing",
    softConfidence:
      softSkills.length >= 2
        ? "high"
        : softSkills.length > 0
          ? "medium"
          : "missing",
  };
}

function cleanEduSegment(seg: string): string {
  return seg
    .replace(/\((?:19|20)\d{2}[^)]*\)/g, "")
    .replace(/\b(?:CGPA|GPA|Grade)\s*[:\-]?\s*[\d./]+/gi, "")
    .replace(/\b(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:19|20\d{2}|present|current)\b/gi, "")
    .replace(/^[,.\-|:\s]+|[,.\-|:\s]+$/g, "")
    .trim();
}

function extractEducationDetails(
  text: string,
  sections: Record<string, string[]>
): {
  education: { value: string; confidence: FieldConfidence };
  university: { value: string; confidence: FieldConfidence };
  department: { value: string; confidence: FieldConfidence };
} {
  const hasEduSection = Boolean(sections.education?.length);
  const eduLines = hasEduSection
    ? sections.education!
    : text.split(/\r?\n/).map(normalizeLine).filter(Boolean);
  const eduBlock = eduLines.join("\n");

  // Break lines into clean comma/pipe/dash segments so degree, university, and department never bleed together
  const segments = eduLines.flatMap((line) =>
    line.split(/\s*(?:\||,|—|–|\s-\s|;|\bat\b|\bfrom\b)\s*/i)
  );

  // 1. Degrees / Educational Qualifications
  const degreePatterns: RegExp[] = [
    /\b(?:Ph\.?\s*D\.?|Doctor(?:ate)?\s+of\s+Philosophy)\b[^,|;\n]*/i,
    /\b(?:M\.?\s*Sc\.?|M\.?\s*S\.?|M\.?\s*Tech|M\.?\s*Eng|M\.?\s*B\.?\s*A\.?|Master(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?)\b[^,|;\n]*/i,
    /\b(?:B\.?\s*Sc\.?|B\.?\s*S\.?|B\.?\s*Tech|B\.?\s*E\.?|B\.?\s*Eng|B\.?\s*B\.?\s*A\.?|B\.?\s*Com|B\.?\s*A\.?|Bachelor(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?)\b[^,|;\n]*/i,
    /\b(?:Diploma\s+in\s+[A-Za-z&\s]+|Associate\s+Degree[^,|;\n]*)\b/i,
    /\b(?:Higher\s+Secondary(?:\s+Certificate)?|HSC|SSC|A-Level|O-Level)\b[^,|;\n]*/i,
  ];

  const foundDegrees: string[] = [];
  for (const seg of segments) {
    const cleanedSeg = cleanEduSegment(seg);
    if (!cleanedSeg) continue;
    for (const regex of degreePatterns) {
      const match = cleanedSeg.match(regex);
      if (match) {
        const deg = cleanEduSegment(match[0]).slice(0, 110);
        if (
          deg &&
          !foundDegrees.some((d) => d.toLowerCase() === deg.toLowerCase())
        ) {
          foundDegrees.push(deg);
        }
        break;
      }
    }
  }
  const educationVal =
    foundDegrees.length > 0 ? foundDegrees.slice(0, 3).join(" | ") : NOT_FOUND;

  // 2. University / Institution (strictly per segment so degrees never bleed in!)
  const uniStrictRegex =
    /(?:^|\b)(?:University\s+of\s+[A-Za-z0-9&.' ]{2,60}|[A-Z][A-Za-z0-9&.'\- ]{1,55}\s+(?:University(?:\s+of\s+[A-Za-z0-9&.' ]{2,60})?|Institute\s+of\s+[A-Za-z0-9& ]{2,55}|College(?:\s+of\s+[A-Za-z0-9& ]{2,45})?|Polytechnic(?:\s+Institute)?))\b/;

  const foundUnis: string[] = [];
  for (const seg of segments) {
    const cleanedSeg = cleanEduSegment(seg);
    if (!cleanedSeg) continue;
    // Skip pure degree segments unless they contain institution words
    const match = cleanedSeg.match(uniStrictRegex);
    if (match) {
      const uni = cleanEduSegment(match[0]).slice(0, 100);
      if (uni && !foundUnis.some((u) => u.toLowerCase() === uni.toLowerCase())) {
        foundUnis.push(uni);
      }
      continue;
    }
    // Check well-known acronyms inside explicit education section
    if (hasEduSection) {
      const words = cleanedSeg.split(/\s+/);
      const acronym = words.find((w) =>
        KNOWN_UNIVERSITY_ACRONYMS.has(w.replace(/[^A-Z]/g, ""))
      );
      if (acronym) {
        const cleanAcr = acronym.replace(/[^A-Z]/g, "");
        if (!foundUnis.includes(cleanAcr)) foundUnis.push(cleanAcr);
      }
    }
  }

  let universityVal =
    foundUnis.length > 0 ? foundUnis.slice(0, 2).join(" | ") : NOT_FOUND;

  if (universityVal === NOT_FOUND && !hasEduSection) {
    const globalUni = text.match(uniStrictRegex);
    if (globalUni) {
      universityVal = cleanEduSegment(globalUni[0]).slice(0, 100);
    }
  }

  // 3. Department / Major (never swallow university or newlines or years)
  const deptPatterns: RegExp[] = [
    /(?:Department[ \t]+of|Major[ \t]+in|Specialization[ \t]+in|B\.?[ \t]*Sc\.?(?:[ \t]*\(Hons\))?[ \t]+in|M\.?[ \t]*Sc\.?[ \t]+in|B\.?[ \t]*Tech[ \t]+in|B\.?[ \t]*E\.?[ \t]+in|M\.?[ \t]*B\.?[ \t]*A\.?[ \t]+in|BBA[ \t]+in|Bachelor[ \t]+of[ \t]+[A-Za-z]+[ \t]+in|Master[ \t]+of[ \t]+[A-Za-z]+[ \t]+in|Diploma[ \t]+in)[ \t]+([A-Za-z& \/-]{2,65})/i,
    /\b(Computer[ \t]+Science(?:[ \t]*(?:&|and)[ \t]*Engineering)?|Software[ \t]+Engineering|Information[ \t]+Technology|Electrical(?:[ \t]*(?:&|and)[ \t]*Electronic)?[ \t]+Engineering|Electronics[ \t]*(?:&|and)[ \t]*Communication[ \t]+Engineering|Mechanical[ \t]+Engineering|Civil[ \t]+Engineering|Data[ \t]+Science|Artificial[ \t]+Intelligence|Business[ \t]+Administration|Accounting(?:[ \t]*(?:&|and)[ \t]*Finance)?|Finance|Marketing|Economics|Management[ \t]+Information[ \t]+Systems|CSE|EEE|BBA|ECE|MIS)\b/i,
  ];

  let departmentVal = NOT_FOUND;
  for (const regex of deptPatterns) {
    const match = eduBlock.match(regex) || (hasEduSection ? null : text.match(regex));
    if (match) {
      const candidateDept = cleanEduSegment(match[1] || match[0])
        .split(/\s+(?:from|at)\s+/i)[0]
        .trim()
        .slice(0, 80);
      if (candidateDept && !/\b(?:University|College|Institute)\b/i.test(candidateDept)) {
        departmentVal = candidateDept;
        break;
      }
    }
  }

  return {
    education: {
      value: educationVal,
      confidence:
        educationVal === NOT_FOUND ? "missing" : hasEduSection ? "high" : "medium",
    },
    university: {
      value: universityVal,
      confidence:
        universityVal === NOT_FOUND ? "missing" : hasEduSection ? "high" : "medium",
    },
    department: {
      value: departmentVal,
      confidence:
        departmentVal === NOT_FOUND
          ? "missing"
          : hasEduSection
            ? "high"
            : "medium",
    },
  };
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function estimateExperienceYears(expText: string): number | undefined {
  if (!expText || expText === NOT_FOUND) return undefined;

  const explicitYears = expText.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/i);
  if (explicitYears) {
    const n = parseFloat(explicitYears[1]);
    if (!Number.isNaN(n) && n >= 0 && n <= 45) return n;
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Month-aware date range regex: "Jan 2021 - Present" or "2020 - 2023"
  const rangeRegex =
    /\b(?:(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+)?(19\d{2}|20[0-3]\d)\s*(?:-|–|—|to)\s*(?:(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+)?(19\d{2}|20[0-3]\d|present|current|now)\b/gi;

  let totalMonths = 0;
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(expText)) !== null) {
    const startMonth = match[1] ? MONTH_MAP[match[1].toLowerCase()] ?? 0 : 0;
    const startYear = parseInt(match[2], 10);
    const endToken = match[4].toLowerCase();
    const isPresent =
      endToken === "present" || endToken === "current" || endToken === "now";
    const endYear = isPresent ? currentYear : parseInt(endToken, 10);
    const endMonth = isPresent
      ? currentMonth
      : match[3]
        ? MONTH_MAP[match[3].toLowerCase()] ?? 11
        : 11;

    const months = (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
    if (months >= 1 && months <= 480) {
      totalMonths += months;
    }
  }

  if (totalMonths > 0) {
    return Math.round((totalMonths / 12) * 10) / 10;
  }
  return undefined;
}

function extractExperience(
  text: string,
  sections: Record<string, string[]>
): { value: string; years?: number; confidence: FieldConfidence } {
  const expLines = sections.experience?.filter(Boolean);
  if (expLines && expLines.length > 0) {
    // Keep concise lines preserving job titles, companies, and date ranges
    const cleanedLines = expLines
      .map((l) => l.replace(/^[\s|•\-_*]+|[\s|]+$/g, "").trim())
      .filter((l) => l.length >= 2);
    const summary = cleanedLines.slice(0, 14).join(" | ").slice(0, 650);
    const years = estimateExperienceYears(cleanedLines.join("\n"));
    return {
      value: summary || NOT_FOUND,
      years,
      confidence: cleanedLines.length >= 2 ? "high" : "medium",
    };
  }

  const expPhrase = text.match(
    /[^\n.]*\b\d+(?:\.\d+)?\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience[^\n.]*/i
  );
  if (expPhrase) {
    const val = expPhrase[0].trim();
    return {
      value: val,
      years: estimateExperienceYears(val),
      confidence: "medium",
    };
  }

  if (/\b(?:fresher|fresh\s+graduate|entry[\s-]level)\b/i.test(text)) {
    return { value: "Fresher / Entry Level", years: 0, confidence: "medium" };
  }

  return { value: NOT_FOUND, confidence: "missing" };
}

function extractSectionSummary(
  lines: string[] | undefined,
  maxLines = 8,
  maxChars = 420
): { value: string; confidence: FieldConfidence } {
  if (!lines || lines.length === 0) {
    return { value: NOT_FOUND, confidence: "missing" };
  }
  const joined = lines.slice(0, maxLines).join(" | ").trim().slice(0, maxChars);
  if (!joined) return { value: NOT_FOUND, confidence: "missing" };
  return {
    value: joined,
    confidence: lines.length >= 2 ? "high" : "medium",
  };
}

function extractAddress(
  text: string,
  sections: Record<string, string[]>
): { value: string; confidence: FieldConfidence } {
  const searchPool = [
    ...(sections.header || []),
    ...(sections.contact || []),
    ...text.split(/\r?\n/).slice(0, 15),
  ];

  for (const line of searchPool) {
    const labeled = line.match(
      /^(?:address|location|city|residence)\s*[:\-]\s*(.+)$/i
    );
    if (labeled && labeled[1].trim().length >= 3) {
      return { value: labeled[1].trim().slice(0, 120), confidence: "high" };
    }
  }

  for (const line of searchPool.slice(0, 10)) {
    if (/@|http|linkedin|github/i.test(line)) continue;
    if (
      /\b(?:Road|Street|St\.|Ave|Avenue|Mirpur|Dhanmondi|Gulshan|Banani|Uttara|Dhaka|Chattogram|Sylhet|Rajshahi|Bangladesh|London|New York|Toronto|Dubai|Singapore|India|USA|UK|Zip|Postal)\b/i.test(
        line
      )
    ) {
      const cleaned = normalizeLine(line).slice(0, 120);
      if (cleaned.length >= 4 && cleaned.length <= 120) {
        return { value: cleaned, confidence: "medium" };
      }
    }
  }

  return { value: NOT_FOUND, confidence: "missing" };
}

export function parseCVText(
  rawText: string,
  options?: {
    customTechnicalSkills?: string[];
    customSoftSkills?: string[];
  }
): ParsedCVResult {
  const rawLines = rawText.split(/\r?\n/);
  const lines = decolumnizeOcrLines(rawLines);

  const sections = splitSections(lines);
  const emailRes = extractEmail(rawText);
  const phoneRes = extractPhone(rawText);
  const urlsRes = extractUrls(rawText);
  const nameRes = extractFullName(lines, sections, emailRes.value);
  const skillsRes = extractSkills(
    rawText,
    sections,
    options?.customTechnicalSkills,
    options?.customSoftSkills
  );
  const eduRes = extractEducationDetails(rawText, sections);
  const expRes = extractExperience(rawText, sections);
  const projRes = extractSectionSummary(sections.projects);
  const certRes = extractSectionSummary(sections.certifications, 6, 320);
  const addrRes = extractAddress(rawText, sections);

  const fieldConfidence: Record<ExtractedFieldKey, FieldConfidence> = {
    fullName: nameRes.confidence,
    email: emailRes.confidence,
    phone: phoneRes.confidence,
    technicalSkills: skillsRes.techConfidence,
    softSkills: skillsRes.softConfidence,
    education: eduRes.education.confidence,
    university: eduRes.university.confidence,
    department: eduRes.department.confidence,
    experience: expRes.confidence,
    projects: projRes.confidence,
    certifications: certRes.confidence,
    linkedin: urlsRes.linkedin.confidence,
    github: urlsRes.github.confidence,
    portfolio: urlsRes.portfolio.confidence,
    address: addrRes.confidence,
  };

  const uncertainFields = (
    Object.entries(fieldConfidence) as [ExtractedFieldKey, FieldConfidence][]
  )
    .filter(([, conf]) => conf === "low" || conf === "medium" || conf === "missing")
    .map(([key]) => key);

  return {
    fullName: nameRes.value,
    email: emailRes.value,
    phone: phoneRes.value,
    technicalSkills: skillsRes.technicalSkills,
    softSkills: skillsRes.softSkills,
    education: eduRes.education.value,
    university: eduRes.university.value,
    department: eduRes.department.value,
    experience: expRes.value,
    experienceYears: expRes.years,
    projects: projRes.value,
    certifications: certRes.value,
    linkedin: urlsRes.linkedin.value,
    github: urlsRes.github.value,
    portfolio: urlsRes.portfolio.value,
    address: addrRes.value,
    fieldConfidence,
    uncertainFields,
    rawText,
  };
}
