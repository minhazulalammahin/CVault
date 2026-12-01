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
    /^(?:summary|profile|objective|career\s+objective|about\s+me|professional\s+summary|executive\s+summary)\b/i,
  skills:
    /^(?:skills|technical\s+skills|core\s+competencies|key\s+skills|competencies|technologies|tech\s+stack|tools\s*&\s*technologies|expertise)\b/i,
  softSkills:
    /^(?:soft\s+skills|interpersonal\s+skills|personal\s+skills|strengths|core\s+strengths)\b/i,
  experience:
    /^(?:experience|work\s+experience|professional\s+experience|employment\s+history|career\s+history|work\s+history|internship|internships)\b/i,
  education:
    /^(?:education|academic\s+background|educational\s+qualification[s]?|academic\s+qualification[s]?|qualifications)\b/i,
  projects:
    /^(?:projects|key\s+projects|academic\s+projects|personal\s+projects|notable\s+projects|selected\s+projects)\b/i,
  certifications:
    /^(?:certifications|certificates|licenses\s*&\s*certifications|courses\s*&\s*certifications|training|awards\s*&\s*certifications)\b/i,
  languages: /^(?:languages|spoken\s+languages)\b/i,
  references: /^(?:references|referees)\b/i,
  contact: /^(?:contact|contact\s+details|personal\s+details|personal\s+info)\b/i,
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
]);

function normalizeLine(line: string): string {
  return line
    .replace(/\u00A0/g, " ")
    .replace(/[|•●▪▫‣◦]/g, " | ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = { header: [] };
  let current = "header";

  for (const rawLine of lines) {
    const clean = rawLine.trim();
    if (!clean) continue;

    // Strip common decorative punctuation around headings
    const headingCandidate = clean.replace(/^[:\-_*#\s]+|[:\-_*#\s]+$/g, "");
    let matchedSection: string | null = null;

    if (headingCandidate.length <= 45) {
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
      // If line has inline content after colon, e.g. "Skills: Python, React"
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
  // Handle occasional OCR spaces around @ or dots
  const normalized = text
    .replace(/\s*@\s*/g, "@")
    .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+)\s*\.\s*([a-zA-Z]{2,})/g, "$1.$2");

  const match = normalized.match(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/
  );
  if (!match) return { value: NOT_FOUND, confidence: "missing" };
  return { value: match[0].toLowerCase(), confidence: "high" };
}

function extractPhone(text: string): { value: string; confidence: FieldConfidence } {
  // Match international (+880, +1, +44, +91, etc.) or local formats
  const phoneRegex =
    /(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,6}(?:[\s.-]?\d{2,4})?/g;

  const candidates = text.match(phoneRegex) || [];
  for (const raw of candidates) {
    const cleaned = raw.trim();
    const digitsOnly = cleaned.replace(/\D/g, "");
    // Avoid matching years (e.g. 2020-2024 -> 8 digits) or zip codes
    if (digitsOnly.length < 9 || digitsOnly.length > 15) continue;
    if (/^(?:19|20)\d{2}[\s.-]*(?:19|20)\d{2}$/.test(cleaned)) continue;
    // Prefer numbers with + or separators or BD 01XXXXXXXXX or 10+ digits
    if (
      cleaned.startsWith("+") ||
      /^01[3-9]\d{8}$/.test(digitsOnly) ||
      digitsOnly.length >= 10
    ) {
      return { value: cleaned, confidence: "high" };
    }
  }

  return { value: NOT_FOUND, confidence: "missing" };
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

  // Generic URLs excluding linkedin/github/email domains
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
    // Must look like a web URL (has http/www or known portfolio TLD)
    if (
      /^https?:\/\//i.test(candidate) ||
      /^www\./i.test(candidate) ||
      /\.(dev|io|me|app|tech|design|site|online|xyz|com|org|net)(?:\/|$)/i.test(
        lower
      )
    ) {
      // Skip common file names like Next.js, Node.js, ASP.NET, Vue.js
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

function extractFullName(
  lines: string[],
  email: string
): { value: string; confidence: FieldConfidence } {
  // 1. Explicit label like "Name: John Doe"
  for (const line of lines.slice(0, 12)) {
    const labelMatch = line.match(/^(?:full\s+name|name)\s*[:\-]\s*(.+)$/i);
    if (labelMatch) {
      const candidate = labelMatch[1].trim();
      if (candidate.length >= 2 && candidate.length <= 60) {
        return { value: candidate, confidence: "high" };
      }
    }
  }

  // 2. Top lines heuristic (most CVs start with candidate name in top 1-6 lines)
  for (const raw of lines.slice(0, 8)) {
    const line = normalizeLine(raw).split("|")[0].trim();
    if (!line || line.length < 3 || line.length > 50) continue;
    if (/@|http|www\.|\d{4,}|linkedin|github/i.test(line)) continue;

    const words = line.split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 4) continue;

    const lowerWords = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, ""));
    if (lowerWords.some((w) => STOP_NAME_WORDS.has(w))) continue;

    // Must look mostly alphabetic (allow dots/hyphens/apostrophes like "Md. Arif Hossain" or "O'Connor")
    const looksLikeName = words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w));
    if (!looksLikeName) continue;

    // Boost confidence if email local part overlaps with a word in the name
    const emailLocal = email !== NOT_FOUND ? email.split("@")[0].toLowerCase() : "";
    const emailMatchesName =
      emailLocal.length > 2 &&
      lowerWords.some((w) => w.length >= 3 && emailLocal.includes(w));

    return {
      value: words.join(" "),
      confidence: emailMatchesName ? "high" : "medium",
    };
  }

  return { value: NOT_FOUND, confidence: "missing" };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

  const searchBlob = [
    ...(sections.skills || []),
    ...(sections.experience || []),
    ...(sections.projects || []),
    text,
  ].join("\n");

  const foundTech = new Set<string>();
  const foundSoft = new Set<string>();

  for (const skill of techDict) {
    const escaped = escapeRegex(skill);
    // Boundary-aware matching that handles C++, C#, .NET, Node.js
    const pattern = new RegExp(`(?:^|[^A-Za-z0-9_])${escaped}(?=$|[^A-Za-z0-9_])`, "i");
    if (pattern.test(searchBlob)) {
      const canonical = SKILL_ALIASES[skill.toLowerCase()] || skill;
      foundTech.add(canonical);
    }
  }

  // Also check explicit alias keys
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

function extractEducationDetails(
  text: string,
  sections: Record<string, string[]>
): {
  education: { value: string; confidence: FieldConfidence };
  university: { value: string; confidence: FieldConfidence };
  department: { value: string; confidence: FieldConfidence };
} {
  const eduLines = sections.education?.length
    ? sections.education
    : text.split(/\r?\n/);
  const eduBlock = eduLines.join("\n");

  // 1. Degree / Educational Qualification
  const degreePatterns: RegExp[] = [
    /\b(?:Ph\.?\s*D\.?|Doctor(?:ate)?\s+of\s+Philosophy)\b[^\n|]*/i,
    /\b(?:M\.?\s*Sc\.?|M\.?\s*S\.?|M\.?\s*Tech|M\.?\s*Eng|M\.?\s*B\.?\s*A\.?|Master(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?)\b[^\n|]*/i,
    /\b(?:B\.?\s*Sc\.?|B\.?\s*S\.?|B\.?\s*Tech|B\.?\s*E\.?|B\.?\s*Eng|B\.?\s*B\.?\s*A\.?|B\.?\s*Com|B\.?\s*A\.?|Bachelor(?:'s)?(?:\s+of\s+[A-Za-z&\s]+)?)\b[^\n|]*/i,
    /\b(?:Diploma\s+in\s+[A-Za-z&\s]+|Associate\s+Degree[^\n|]*)\b/i,
    /\b(?:HSC|SSC|A-Level|O-Level|High\s+School)\b[^\n|]*/i,
  ];

  let educationVal = NOT_FOUND;
  for (const regex of degreePatterns) {
    const match = eduBlock.match(regex);
    if (match) {
      educationVal = match[0].trim().slice(0, 140);
      break;
    }
  }

  // 2. University / Institution
  const uniRegex =
    /(?:[A-Z][A-Za-z0-9&.,'\-\s]{1,70}\s+)?(?:University(?:\s+of\s+[A-Za-z0-9&.,'\-\s]{2,60})?|Institute\s+of\s+[A-Za-z0-9&\s]{2,60}|College(?:\s+of\s+[A-Za-z0-9&\s]{2,50})?|Polytechnic(?:\s+Institute)?)/i;

  const uniLine = eduLines.find((l) =>
    /\b(?:University|Institute\s+of\s+|College|Academy|Polytechnic|School\s+of)\b/i.test(
      l
    )
  );
  let universityVal = NOT_FOUND;
  if (uniLine) {
    const uniMatch = uniLine.match(uniRegex);
    universityVal = uniMatch
      ? uniMatch[0].replace(/[,.\-|]+$/, "").trim()
      : uniLine.trim().slice(0, 100);
  } else {
    const globalUni = text.match(uniRegex);
    if (globalUni) {
      universityVal = globalUni[0].replace(/[,.\-|]+$/, "").trim();
    }
  }

  // 3. Department / Major
  const deptPatterns: RegExp[] = [
    /(?:Department\s+of|Major\s+in|Specialization\s+in|B\.?\s*Sc\.?\s+in|M\.?\s*Sc\.?\s+in|B\.?\s*Tech\s+in|Bachelor\s+of\s+[A-Za-z]+\s+in)\s+([A-Za-z&\s,/-]{3,70})/i,
    /\b(Computer\s+Science(?:\s*(?:&|and)\s*Engineering)?|Software\s+Engineering|Information\s+Technology|Electrical(?:\s*(?:&|and)\s*Electronic)?\s+Engineering|Mechanical\s+Engineering|Civil\s+Engineering|Data\s+Science|Artificial\s+Intelligence|Business\s+Administration|Finance|Marketing|Accounting|Economics|Management\s+Information\s+Systems|CSE|EEE|BBA|ECE|IT)\b/i,
  ];

  let departmentVal = NOT_FOUND;
  for (const regex of deptPatterns) {
    const match = eduBlock.match(regex) || text.match(regex);
    if (match) {
      departmentVal = (match[1] || match[0])
        .replace(/[,.\-|]+$/, "")
        .trim()
        .slice(0, 80);
      break;
    }
  }

  return {
    education: {
      value: educationVal,
      confidence:
        educationVal === NOT_FOUND
          ? "missing"
          : sections.education?.length
            ? "high"
            : "medium",
    },
    university: {
      value: universityVal,
      confidence:
        universityVal === NOT_FOUND
          ? "missing"
          : sections.education?.length
            ? "high"
            : "medium",
    },
    department: {
      value: departmentVal,
      confidence: departmentVal === NOT_FOUND ? "missing" : "medium",
    },
  };
}

function estimateExperienceYears(expText: string): number | undefined {
  if (!expText || expText === NOT_FOUND) return undefined;

  const explicitYears = expText.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)/i);
  if (explicitYears) {
    const n = parseFloat(explicitYears[1]);
    if (!Number.isNaN(n) && n >= 0 && n <= 45) return n;
  }

  // Calculate span from year ranges like 2020 - 2023 or 2021 - Present
  const currentYear = new Date().getFullYear();
  const rangeRegex =
    /\b(19\d{2}|20[0-3]\d)\s*(?:-|–|—|to)\s*(19\d{2}|20[0-3]\d|present|current|now)\b/gi;
  let totalMonths = 0;
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(expText)) !== null) {
    const startY = parseInt(match[1], 10);
    const endRaw = match[2].toLowerCase();
    const endY =
      endRaw === "present" || endRaw === "current" || endRaw === "now"
        ? currentYear
        : parseInt(endRaw, 10);
    if (endY >= startY && endY - startY <= 40) {
      totalMonths += Math.max(6, (endY - startY) * 12);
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
  const expLines = sections.experience;
  if (expLines && expLines.length > 0) {
    const summary = expLines.slice(0, 12).join(" | ").slice(0, 500);
    const years = estimateExperienceYears(expLines.join("\n"));
    return {
      value: summary,
      years,
      confidence: expLines.length >= 2 ? "high" : "medium",
    };
  }

  // Fallback: look for "X years of experience" in summary or full text
  const expPhrase = text.match(
    /[^\n.]*\b\d+\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience[^\n.]*/i
  );
  if (expPhrase) {
    const val = expPhrase[0].trim();
    return {
      value: val,
      years: estimateExperienceYears(val),
      confidence: "medium",
    };
  }

  // Fresher / Entry-level explicit mention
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

  // Look for street/city/country indicators in header lines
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
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => normalizeLine(l))
    .filter(Boolean);

  const sections = splitSections(lines);
  const emailRes = extractEmail(rawText);
  const phoneRes = extractPhone(rawText);
  const urlsRes = extractUrls(rawText);
  const nameRes = extractFullName(lines, emailRes.value);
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
