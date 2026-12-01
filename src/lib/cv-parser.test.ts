import { describe, expect, it } from "vitest";
import { NOT_FOUND, parseCVText } from "./cv-parser";
import { findDuplicateCandidates } from "./duplicate-detection";
import type { CandidateRecord } from "@/types/candidate";

describe("CV Parser Engine", () => {
  it("extracts all 15 fields accurately from a standard technical CV", () => {
    const sampleCv = `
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

    const parsed = parseCVText(sampleCv);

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
    expect(parsed.university).toContain("Bangladesh University of Engineering and Technology");
    expect(parsed.department).toContain("Computer Science");
    expect(parsed.experience).toContain("ApexTech Solutions");
    expect(parsed.projects).toContain("CV Scanner AI");
    expect(parsed.certifications).toContain("AWS Certified Cloud Practitioner");
    expect(parsed.linkedin).toBe("https://linkedin.com/in/nafisa-rahman");
    expect(parsed.github).toBe("https://github.com/nafisa-dev");
    expect(parsed.portfolio).toBe("https://nafisadev.io");
    expect(parsed.address).toContain("Dhanmondi");
    expect(parsed.rawText).toBe(sampleCv);
  });

  it("never invents missing information and returns 'Not Found' for unavailable fields", () => {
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
    expect(parsed.experience).toBe(NOT_FOUND);
    expect(parsed.projects).toBe(NOT_FOUND);
    expect(parsed.certifications).toBe(NOT_FOUND);
    expect(parsed.address).toBe(NOT_FOUND);
    expect(parsed.uncertainFields).toContain("email");
    expect(parsed.uncertainFields).toContain("phone");
  });

  it("supports custom skills dictionary entries", () => {
    const cv = `
      Rafiul Islam
      rafi@example.com
      Tools: Tally Prime, AutoCAD Civil 3D
    `;

    const parsed = parseCVText(cv, {
      customTechnicalSkills: ["Tally Prime", "AutoCAD Civil 3D"],
    });

    expect(parsed.technicalSkills).toEqual(
      expect.arrayContaining(["Tally Prime", "AutoCAD Civil 3D"])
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

