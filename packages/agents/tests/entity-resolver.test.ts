import { describe, expect, it } from "vitest";

import { buildHeuristicEntityResolution } from "../src";

const HSBC_RESULT = {
  url: "https://find-and-update.company-information.service.gov.uk/company/00445790",
  title: "HSBC Holdings PLC — Companies House",
  content: "HSBC Holdings PLC incorporated in England and Wales. Registration number 00445790.",
  score: 0.9
};

const UNRELATED_RESULT = {
  url: "https://unrelated.example.com",
  title: "Random page",
  content: "Nothing relevant here at all.",
  score: 0.2
};

describe("buildHeuristicEntityResolution — contract tests", () => {
  it("picks up winning candidates from results mentioning the subject name", () => {
    const result = buildHeuristicEntityResolution({
      subjectName: "HSBC Holdings",
      legalName: "HSBC HOLDINGS PLC",
      entityType: "organization",
      jurisdiction: "GB",
      searchResults: [HSBC_RESULT, UNRELATED_RESULT]
    });

    expect(result.winningCandidates.length).toBeGreaterThanOrEqual(1);
    expect(result.winningCandidates[0]?.sourceDomain).toContain("company-information.service.gov.uk");
  });

  it("does not include unrelated results as winning candidates", () => {
    const result = buildHeuristicEntityResolution({
      subjectName: "HSBC Holdings",
      entityType: "organization",
      searchResults: [UNRELATED_RESULT]
    });

    // Unrelated result should not be a winning candidate
    expect(result.winningCandidates.every((c) => !c.sourceDomain.includes("unrelated"))).toBe(true);
  });

  it("returns an object with expected shape", () => {
    const result = buildHeuristicEntityResolution({
      subjectName: "HSBC Holdings",
      entityType: "organization",
      searchResults: [HSBC_RESULT]
    });

    expect(result).toHaveProperty("winningCandidates");
    expect(result).toHaveProperty("additionalCandidates");
    expect(result).toHaveProperty("supportingSourceUrls");
    expect(Array.isArray(result.winningCandidates)).toBe(true);
    expect(Array.isArray(result.supportingSourceUrls)).toBe(true);
  });

  it("handles empty search results without throwing", () => {
    const result = buildHeuristicEntityResolution({
      subjectName: "Acme Org",
      entityType: "organization",
      searchResults: []
    });
    expect(result.winningCandidates).toHaveLength(0);
  });
});
