import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  appendCaseEvent,
  createCase,
  createCaseSubject,
  createFinding,
  createInvestigationReport,
  createLead,
  createMatchCandidate,
  createOwnershipEdge,
  createRiskDecision,
  createSourceCoverage,
  createTestPrisma
} from "@aml-dd/db";

import {
  buildFinalHtmlReportInput,
  createFinalHtmlReport
} from "../src/jobs/final-html-report-generator";

describe("final html report generator", () => {
  let testDb: Awaited<ReturnType<typeof createTestPrisma>>;
  let caseId: string;
  let subjectId: string;
  const now = "2026-04-12T00:00:00.000Z";

  beforeEach(async () => {
    testDb = await createTestPrisma();
    caseId = randomUUID();
    subjectId = randomUUID();

    await createCase(testDb.prisma, {
      id: caseId,
      status: "ready_for_final_review",
      ownerUserId: "user-analyst-1",
      mode: "enhanced_dd",
      policyVersion: "policy.v2",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      currentPhase: "analyst_review",
      finalRiskRating: "high",
      createdAt: now,
      updatedAt: now
    });

    await createCaseSubject(testDb.prisma, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: "organization",
      displayName: "Grey Zone Trading Ltd.",
      legalName: "Grey Zone Trading Ltd.",
      aliases: ["Grey Zone"],
      jurisdiction: "GB",
      registrationNumber: "12345678"
    });

    await createFinding(testDb.prisma, {
      id: randomUUID(),
      caseId,
      subjectId,
      category: "sanctions",
      status: "system_generated",
      evidenceTier: "tier_1",
      title: "Possible OFAC overlap",
      summary: "Name and jurisdiction overlap require final review.",
      sourceRefs: ["ofac-cons"],
      artifactRefs: [],
      relatedMatchCandidateIds: [],
      relatedOwnershipEdgeIds: [],
      createdBy: "system",
      createdAt: now
    });

    await testDb.prisma.sourceSnapshot.create({
      data: {
        id: "snapshot-1",
        sourceDefinitionId: "ofac-cons",
        fetchedAt: new Date(now),
        versionLabel: "test-snapshot",
        contentHash: "test-content-hash",
        parserVersion: "test-parser",
        status: "available",
        artifactRef: "fixtures/test/ofac-cons.json",
        metadata: {}
      }
    });

    await createMatchCandidate(testDb.prisma, {
      id: randomUUID(),
      caseId,
      subjectId,
      sourceListId: "ofac-cons",
      sourceSnapshotId: "snapshot-1",
      sourceEntityId: "entity-1",
      queryVariant: "Grey Zone Trading Ltd.",
      matchState: "possible_hit",
      reasoningLevel: "alias_compatible",
      scores: { overall: 0.94 },
      matchedFields: { name: "Grey Zone Trading Ltd." },
      conflictingFields: {},
      missingFields: ["date_of_birth"],
      assessmentSummary: "Manual review required.",
      recommendedAction: "analyst_review",
      assessedBy: "rules",
      assessedAt: now
    });

    await createSourceCoverage(testDb.prisma, {
      id: randomUUID(),
      caseId,
      sourceDefinitionId: "ofac-cons",
      sourceSnapshotId: "snapshot-1",
      coverageState: "found_result",
      requiredByPolicy: true,
      blocksFinalLowRisk: true,
      searchedAt: now,
      querySummary: "Grey Zone Trading Ltd.",
      variantsUsed: ["Grey Zone Trading Ltd.", "Grey Zone"],
      artifactRefs: []
    });

    await createLead(testDb.prisma, {
      id: randomUUID(),
      caseId,
      subjectId,
      leadType: "adverse_media",
      title: "Adverse media article",
      summary: "Article links the company to sanctions-evasion logistics.",
      url: "https://example.com/adverse-media",
      sourceDomain: "example.com",
      discoveredBy: "agent",
      discoveredAt: now,
      relevanceScore: 0.82,
      status: "needs_follow_up",
      artifactRefs: [],
      sourceRefs: ["https://example.com/adverse-media"]
    });

    await createOwnershipEdge(testDb.prisma, {
      id: randomUUID(),
      caseId,
      fromSubjectId: subjectId,
      toSubjectId: randomUUID(),
      relationshipType: "shareholder",
      verificationState: "confirmed",
      percentage: 75,
      evidenceTier: "tier_2",
      sourceRefs: ["companies-house"],
      artifactRefs: [],
      createdBy: "system",
      createdAt: now
    });

    await createRiskDecision(testDb.prisma, {
      id: randomUUID(),
      caseId,
      policyVersion: "policy.v2",
      rating: "high",
      decisionType: "final_analyst_rating",
      ruleId: "analyst.review.final-rating",
      ruleInputs: { reasonCode: "material_match" },
      output: { rating: "high" },
      rationale: "Analyst confirmed the match risk remains high.",
      relatedFindingIds: [],
      relatedMatchCandidateIds: [],
      relatedOwnershipEdgeIds: [],
      relatedSourceCoverageIds: [],
      createdAt: now,
      createdBy: "analyst"
    });

    await appendCaseEvent(testDb.prisma, {
      id: randomUUID(),
      caseId,
      actorType: "system",
      eventType: "case_screening_completed",
      summary: "Screening completed with one escalated candidate.",
      payload: { escalatedCandidates: 1 },
      createdAt: now
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testDb.cleanup();
  });

  it("builds canonical-only normalized input when no investigation report exists", async () => {
    const reportInput = await buildFinalHtmlReportInput(testDb.prisma, caseId);

    expect(reportInput.case.caseId).toBe(caseId);
    expect(reportInput.case.status).toBe("ready_for_final_review");
    expect(reportInput.primarySubject.displayName).toBe("Grey Zone Trading Ltd.");
    expect(reportInput.findings).toHaveLength(1);
    expect(reportInput.matchCandidates).toHaveLength(1);
    expect(reportInput.sourceCoverage).toHaveLength(1);
    expect(reportInput.riskDecisions[0]?.decisionType).toBe("final_analyst_rating");
    expect(reportInput.leadSummary[0]?.leadType).toBe("adverse_media");
    expect(reportInput.ownershipAndControl[0]?.relationshipType).toBe("shareholder");
    expect(reportInput.eventTraceSummary).toEqual([
      {
        eventType: "case_screening_completed",
        summary: "Screening completed with one escalated candidate.",
        createdAt: now
      }
    ]);
    expect(reportInput.investigationReport).toBeNull();
  });

  it("includes the latest investigation report summary when present", async () => {
    await createInvestigationReport(testDb.prisma, {
      id: randomUUID(),
      caseId,
      version: 1,
      status: "final",
      narrative: "Full narrative for the final investigation report.",
      executiveSummary: "Investigation confirms elevated sanctions risk.",
      keyFindings: [
        {
          category: "sanctions",
          title: "Likely sanctioned counterparty overlap",
          summary: "Ownership and trade route analysis indicate heightened risk.",
          severity: "high",
          sources: ["https://example.com/investigation-source"]
        }
      ],
      sources: [
        {
          title: "Investigation source",
          url: "https://example.com/investigation-source",
          domain: "example.com",
          relevance: "primary"
        }
      ],
      coordinatorTrace: [
        {
          agentStep: "ownership_review",
          summary: "Reviewed corporate ownership records."
        },
        {
          agentStep: "adverse_media_review",
          summary: "Reviewed adverse media and shipping links."
        }
      ],
      specialistOutputs: {},
      triggeredSignals: ["sanctions_ambiguity"],
      generatedAt: now,
      generatedBy: "system"
    });

    const reportInput = await buildFinalHtmlReportInput(testDb.prisma, caseId);

    expect(reportInput.investigationReport).not.toBeNull();
    expect(reportInput.investigationReport?.executiveSummary).toContain("elevated sanctions risk");
    expect(reportInput.investigationReport?.keyFindings).toHaveLength(1);
    expect(reportInput.investigationReport?.traceSummary).toEqual([
      "ownership_review: Reviewed corporate ownership records.",
      "adverse_media_review: Reviewed adverse media and shipping links."
    ]);
  });

  it("returns a non-persisted html artifact with metadata", async () => {
    const report = await createFinalHtmlReport(testDb.prisma, caseId, {
      renderHtml: vi.fn(async (input) => {
        expect(input.case.caseId).toBe(caseId);
        return "<!DOCTYPE html><html><body><h1>Final report</h1></body></html>";
      })
    });

    expect(report.caseId).toBe(caseId);
    expect(report.includedInvestigationReport).toBe(false);
    expect(report.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(report.html).toContain("<!DOCTYPE html>");
  });
});
