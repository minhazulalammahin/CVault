import { describe, expect, it } from "vitest";
import { NOT_FOUND, parseCVText } from "./cv-parser";
import { findDuplicateCandidates } from "./duplicate-detection";
import { sanitizeExternalUrl } from "./utils";
import type { CandidateRecord } from "@/types/candidate";

describe("CV Parser Engine — 12 Real-World Layouts & Edge Cases", () => {
  it("Layout 1: extracts all core fields from a standard single-column technical CV", () => {
    const cv = `
      Nafisa Rahman
      Address: Dhanmondi, Dhaka
      nafisa.rahman@gmail.com | +8801712345678
      linkedin.com/in/nafisa-rahman | github.com/nafisa-dev | https://nafisadev.io

      SUMMARY
      Frontend Engineer with 3+ years of experience building React and Next.js applications.

      TECHNICAL SKILLS
      React, TypeScript, Next.js, Tailwind CSS, Node.js, PostgreSQL, Docker

      SOFT SKILLS
      Communication, Team Leadership, Problem Solving

      EXPERIENCE
      Frontend Engineer - ApexTech Solutions (2022 - Present)
      Built recruitment analytics dashboards and PDF viewers.

      EDUCATION
      B.Sc. in Computer Science & Engineering
      Bangladesh University of Engineering and Technology

      PROJECTS
      CV Scanner AI - Offline browser OCR recruitment app

      CERTIFICATIONS
      AWS Certified Cloud Practitioner
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Nafisa Rahman");
    expect(parsed.email).toBe("nafisa.rahman@gmail.com");
    expect(parsed.phone).toBe("+8801712345678");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["React", "TypeScript", "Next.js", "PostgreSQL", "Docker"])
    );
    expect(parsed.softSkills).toEqual(
      expect.arrayContaining(["Communication", "Team Leadership", "Problem Solving"])
    );
    expect(parsed.education).toContain("B.Sc.");
    expect(parsed.university).toBe("Bangladesh University of Engineering and Technology");
    expect(parsed.department).toContain("Computer Science");
    expect(parsed.experience).toContain("ApexTech Solutions");
    expect(parsed.rawText).toBe(cv);
  });

  it("Layout 2: reconstructs two-column OCR text separated by wide whitespace gaps", () => {
    const twoColOcr = `
      FARHANA YASMIN
      farhana.y@gmail.com | +8801911223344

      SKILLS                              WORK EXPERIENCE
      Python, SQL, Power BI               Data Analyst - FinPulse Ltd (Jan 2022 - Present)
      Tableau, Pandas, Excel              Built automated cohort & churn dashboards.
      Critical Thinking, Teamwork         Junior Analyst - DataBridge (2020 - 2021)

      EDUCATION                           CERTIFICATIONS
      M.Sc. in Data Science               Google Data Analytics Certificate
      North South University
    `;

    const parsed = parseCVText(twoColOcr);
    expect(parsed.fullName).toBe("Farhana Yasmin");
    expect(parsed.email).toBe("farhana.y@gmail.com");
    expect(parsed.phone).toBe("+8801911223344");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Python", "SQL", "Power BI", "Tableau", "Pandas", "Excel"])
    );
    expect(parsed.softSkills).toEqual(
      expect.arrayContaining(["Critical Thinking", "Teamwork"])
    );
    expect(parsed.education).toContain("M.Sc.");
    expect(parsed.university).toBe("North South University");
    expect(parsed.department).toBe("Data Science");
    expect(parsed.experience).toContain("FinPulse Ltd");
    expect(parsed.experienceYears).toBeGreaterThanOrEqual(3);
  });

  it("Layout 3: handles decorative letter-spaced headings and ALL-CAPS name", () => {
    const cv = `
      MD. TANVIR AHMED
      tanvir.ahmed@outlook.com | 01819876543

      S K I L L S
      Java, Spring Boot, Microservices, MySQL, Kubernetes

      W O R K   E X P E R I E N C E
      Software Engineer, CloudNine Systems (2021 - 2025)

      E D U C A T I O N
      B.Sc. in Software Engineering, University of Dhaka
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Md. Tanvir Ahmed");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Java", "Spring Boot", "Microservices", "MySQL", "Kubernetes"])
    );
    expect(parsed.experience).toContain("CloudNine Systems");
    expect(parsed.education).toBe("B.Sc. in Software Engineering");
    expect(parsed.university).toBe("University of Dhaka");
    expect(parsed.department).toBe("Software Engineering");
  });

  it("Layout 4: extracts name with job title suffix without confusing with company names", () => {
    const cv = `
      CURRICULUM VITAE
      Apex Innovations Ltd.
      Sarah Jenkins — Senior Product Manager
      sarah.jenkins@company.io | +1 415-555-0192

      EXPERIENCE
      Senior Product Manager at Apex Innovations Ltd. (2020 - Present)
      Led cross-functional agile teams of 14 engineers.

      SKILLS
      Jira, Figma, Agile, Scrum, Stakeholder Management, Leadership
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Sarah Jenkins");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Jira", "Figma", "Agile", "Scrum"])
    );
    expect(parsed.softSkills).toEqual(
      expect.arrayContaining(["Stakeholder Management", "Leadership"])
    );
  });

  it("Layout 5: extracts multiple unique emails and multiple phone numbers while deduplicating formatting variants", () => {
    const cv = `
      Name: Arifuzzaman Khan
      Email: arif.khan@gmail.com | Alternate: arif.work@techcorp.com
      Phone: +8801712345678, 01712-345678, +8801911556677

      EDUCATION
      B.Tech in Computer Science, IIT Delhi
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Arifuzzaman Khan");
    expect(parsed.email).toBe("arif.khan@gmail.com, arif.work@techcorp.com");
    expect(parsed.phone).toBe("+8801712345678, +8801911556677");
  });

  it("Layout 6: prevents degree from bleeding into university on single-line hyphenated education", () => {
    const cv = `
      Rafiul Islam
      rafi@example.com | 01612349876

      EDUCATION
      B.Sc. in Computer Science - North South University (2019 - 2023)
      CGPA: 3.82/4.00
    `;

    const parsed = parseCVText(cv);
    expect(parsed.education).toBe("B.Sc. in Computer Science");
    expect(parsed.university).toBe("North South University");
    expect(parsed.department).toBe("Computer Science");
  });

  it("Layout 7: handles multiple degrees across institutions cleanly", () => {
    const cv = `
      Sadia Afrin
      sadia.afrin@gmail.com | +8801755667788

      ACADEMIC BACKGROUND
      M.Sc. in Artificial Intelligence, University of Dhaka (2022 - 2024)
      B.Sc. in Computer Science & Engineering, BRAC University (2018 - 2022)
    `;

    const parsed = parseCVText(cv);
    expect(parsed.education).toContain("M.Sc. in Artificial Intelligence");
    expect(parsed.education).toContain("B.Sc. in Computer Science & Engineering");
    expect(parsed.university).toContain("University of Dhaka");
    expect(parsed.university).toContain("BRAC University");
    expect(parsed.department).toBe("Artificial Intelligence");
  });

  it("Layout 8: extracts fresher / internship CV with academic projects", () => {
    const cv = `
      Mehedi Hasan
      mehedi.cse@gmail.com | +8801511223344

      OBJECTIVE
      Fresh graduate seeking an entry-level mobile developer role.

      SKILLS
      Flutter, Dart, Firebase, REST API, Git, Time Management, Quick Learner

      PROJECTS
      Campus Ride Share App | Offline Attendance Scanner

      EDUCATION
      B.Sc. in CSE, Khulna University of Engineering & Technology
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Mehedi Hasan");
    expect(parsed.experience).toBe("Fresher / Entry Level");
    expect(parsed.experienceYears).toBe(0);
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Flutter", "Dart", "Firebase", "REST API", "Git"])
    );
    expect(parsed.softSkills).toEqual(
      expect.arrayContaining(["Time Management", "Quick Learner"])
    );
    expect(parsed.university).toContain("Khulna University");
    expect(parsed.department).toBe("CSE");
  });

  it("Layout 9: merges multi-page CV text and ignores References when detecting candidate name", () => {
    const multiPageCv = `
      Tariqul Islam
      tariq.dev@gmail.com | +8801799887766

      WORK EXPERIENCE
      Backend Developer, ShopUp (May 2022 - Dec 2024)
      Built payment reconciliation microservices using Node.js and PostgreSQL.

      --- Page Break ---

      EDUCATION
      Bachelor of Science in Information Technology
      American International University-Bangladesh

      REFERENCES
      Dr. Kamal Uddin, Professor, AIUB
    `;

    const parsed = parseCVText(multiPageCv);
    expect(parsed.fullName).toBe("Tariqul Islam");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Node.js", "PostgreSQL", "Microservices"])
    );
    expect(parsed.experience).toContain("ShopUp");
    expect(parsed.education).toContain("Bachelor of Science");
    expect(parsed.department).toBe("Information Technology");
  });

  it("Layout 10: extracts non-engineering Business / Finance / Accounting CV", () => {
    const cv = `
      Nusrat Jahan
      nusrat.finance@gmail.com | +8801822334455

      PROFESSIONAL EXPERIENCE
      Senior Accounts Executive — Prime Retail Group (2020 - Present)
      Managed VAT, tax audits, payroll, and monthly financial reporting.

      SKILLS
      Microsoft Excel, QuickBooks, Tally, Accounting, Communication, Negotiation, Attention to Detail

      EDUCATION
      MBA in Finance, East West University
      BBA in Accounting, East West University
    `;

    const parsed = parseCVText(cv);
    expect(parsed.fullName).toBe("Nusrat Jahan");
    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Microsoft Excel", "QuickBooks", "Tally", "Accounting"])
    );
    expect(parsed.softSkills).toEqual(
      expect.arrayContaining(["Communication", "Negotiation", "Attention to Detail"])
    );
    expect(parsed.education).toContain("MBA in Finance");
    expect(parsed.university).toBe("East West University");
    expect(parsed.department).toBe("Finance");
  });

  it("Layout 11: cleans noisy OCR spacing in emails and stops experience before Hobbies/Declaration", () => {
    const noisyOcr = `
      Tasnim Tabassum
      tasnim . tabassum @ gmail . com | +880 1711-002233

      EXPERIENCE
      UI/UX Designer at PixelCraft Studio (2023 - 2025)
      Designed mobile checkout flows in Figma.

      HOBBIES
      Photography, Reading, Traveling

      DECLARATION
      I hereby declare all information is true.
    `;

    const parsed = parseCVText(noisyOcr);
    expect(parsed.fullName).toBe("Tasnim Tabassum");
    expect(parsed.email).toBe("tasnim.tabassum@gmail.com");
    expect(parsed.experience).toContain("PixelCraft Studio");
    expect(parsed.experience).not.toContain("Photography");
    expect(parsed.experience).not.toContain("hereby declare");
    expect(parsed.technicalSkills).toEqual(expect.arrayContaining(["UI/UX", "Figma"]));
  });

  it("Layout 12: never invents missing fields and flags sparse CVs with 'Not Found'", () => {
    const minimalCv = `
      CURRICULUM VITAE
      Name: Karim Uddin
      Skills: Microsoft Excel, Tally
    `;

    const parsed = parseCVText(minimalCv);
    expect(parsed.fullName).toBe("Karim Uddin");
    expect(parsed.email).toBe(NOT_FOUND);
    expect(parsed.phone).toBe(NOT_FOUND);
    expect(parsed.linkedin).toBe(NOT_FOUND);
    expect(parsed.github).toBe(NOT_FOUND);
    expect(parsed.portfolio).toBe(NOT_FOUND);
    expect(parsed.education).toBe(NOT_FOUND);
    expect(parsed.university).toBe(NOT_FOUND);
    expect(parsed.department).toBe(NOT_FOUND);
    expect(parsed.experience).toBe(NOT_FOUND);
    expect(parsed.projects).toBe(NOT_FOUND);
    expect(parsed.certifications).toBe(NOT_FOUND);
    expect(parsed.address).toBe(NOT_FOUND);
    expect(parsed.uncertainFields).toContain("email");
    expect(parsed.uncertainFields).toContain("phone");
    expect(parsed.uncertainFields).toContain("education");
  });

  it("supports custom expandable skills dictionary entries and explicit skill section tokens", () => {
    const cv = `
      Rafiul Islam
      rafi@example.com
      SKILLS
      Tally Prime, AutoCAD Civil 3D, SAP S/4HANA
    `;

    const parsed = parseCVText(cv, {
      customTechnicalSkills: ["Tally Prime", "AutoCAD Civil 3D"],
    });

    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Tally Prime", "AutoCAD Civil 3D", "SAP S/4HANA"])
    );
  });
});

describe("Duplicate Detection", () => {
  const baseList: CandidateRecord[] = [
    {
      id: 1,
      candidateId: "CAND-0001",
      batchLabel: "Fair",
      fullName: "Nafisa Rahman",
      email: "nafisa@example.com",
      phone: "+8801712345678",
      technicalSkills: [],
      softSkills: [],
      education: NOT_FOUND,
      university: NOT_FOUND,
      department: NOT_FOUND,
      experience: NOT_FOUND,
      projects: NOT_FOUND,
      certifications: NOT_FOUND,
      linkedin: NOT_FOUND,
      github: NOT_FOUND,
      portfolio: NOT_FOUND,
      address: NOT_FOUND,
      status: "Pending",
      reviewState: "Approved",
      rawOcrText: "",
      ocrConfidence: 90,
      fieldConfidence: {
        fullName: "high",
        email: "high",
        phone: "high",
        technicalSkills: "missing",
        softSkills: "missing",
        education: "missing",
        university: "missing",
        department: "missing",
        experience: "missing",
        projects: "missing",
        certifications: "missing",
        linkedin: "missing",
        github: "missing",
        portfolio: "missing",
        address: "missing",
      },
      uncertainFields: [],
      scanDate: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceType: "camera",
      pageCount: 1,
    },
  ];

  it("detects duplicates by case-insensitive email and normalized phone", () => {
    const matches = findDuplicateCandidates(
      {
        candidateId: "CAND-0002",
        email: "NAFISA@EXAMPLE.COM",
        phone: "01712-345678",
      },
      baseList
    );

    expect(matches).toHaveLength(1);
    expect(matches[0].matchedBy).toEqual(["email", "phone"]);
  });

  it("does not flag 'Not Found' values as duplicates", () => {
    const matches = findDuplicateCandidates(
      {
        candidateId: "CAND-0003",
        email: NOT_FOUND,
        phone: NOT_FOUND,
      },
      baseList
    );
    expect(matches).toHaveLength(0);
  });
});

describe("URL Sanitization", () => {
  it("allows safe http/https URLs and blocks javascript:/data: protocols", () => {
    expect(sanitizeExternalUrl("https://github.com/minhaz")).toBe(
      "https://github.com/minhaz"
    );
    expect(sanitizeExternalUrl("linkedin.com/in/test")).toBe(
      "https://linkedin.com/in/test"
    );
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeExternalUrl("data:text/html,<script>")).toBeNull();
    expect(sanitizeExternalUrl(NOT_FOUND)).toBeNull();
  });
});
