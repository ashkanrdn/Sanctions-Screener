import { beforeEach, describe, expect, it, vi } from "vitest";

const generateTextWithReasoning = vi.fn();

vi.mock("../src/runtime", () => ({
  generateTextWithReasoning
}));

describe("generateFinalHtmlReport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("uses the reasoning text path for final HTML generation", async () => {
    generateTextWithReasoning.mockResolvedValue(
      "<!DOCTYPE html><html><body><h1>LLM report</h1></body></html>"
    );

    const { generateFinalHtmlReport } = await import("../src/final-html-report");
    const html = await generateFinalHtmlReport({
      downloadPath: "/cases/case-123/final-report?download=1",
      report: sampleReport()
    });

    expect(html).toContain("<!DOCTYPE html>");
    expect(generateTextWithReasoning).toHaveBeenCalledTimes(1);
    expect(generateTextWithReasoning).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: expect.stringContaining("\"caseId\": \"case-123\""),
        system: expect.stringContaining("Executive summary")
      })
    );
  });

  it("falls back to deterministic HTML when reasoning generation throws", async () => {
    generateTextWithReasoning.mockRejectedValue(new Error("reasoning unavailable"));

    const { generateFinalHtmlReport } = await import("../src/final-html-report");
    const html = await generateFinalHtmlReport({
      downloadPath: "/cases/case-123/final-report?download=1",
      report: sampleReport()
    });

    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Download HTML");
    expect(html).toContain("Final Due Diligence Report");
  });
});

function sampleReport() {
  return {
    case: {
      caseId: "case-123",
      mode: "enhanced_dd",
      status: "ready_for_final_review",
      policyVersion: "policy.v2",
      finalRiskRating: "high",
      createdAt: "2026-04-12T00:00:00.000Z",
      finalizedAt: null
    },
    primarySubject: {
      id: "subject-123",
      displayName: "Grey Zone Trading Ltd.",
      legalName: "Grey Zone Trading Ltd.",
      entityType: "organization",
      jurisdiction: "GB",
      registrationNumber: "12345678",
      aliases: ["Grey Zone"]
    },
    findings: [],
    matchCandidates: [
      {
        id: "candidate-123",
        sourceListId: "ofac-cons",
        matchState: "possible_hit",
        reasoningLevel: "alias_compatible",
        assessmentSummary: "Manual review required.",
        score: 0.94
      }
    ],
    sourceCoverage: [],
    riskDecisions: [
      {
        id: "decision-123",
        decisionType: "final_analyst_rating",
        rating: "high",
        rationale: "Analyst confirmed elevated sanctions risk.",
        createdAt: "2026-04-12T00:00:00.000Z",
        createdBy: "analyst"
      }
    ],
    leadSummary: [],
    ownershipAndControl: [],
    analystDispositionSummary: {
      totalFindings: 1,
      findingsWithDisposition: 1,
      finalDecisionRationale: "Analyst confirmed elevated sanctions risk."
    },
    investigationReport: null,
    eventTraceSummary: []
  };
}
