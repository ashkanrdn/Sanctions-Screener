import { describe, expect, it } from "vitest";

import {
  createFinding,
  createLead,
  createRiskDecision,
  createTestPrisma
} from "@aml-dd/db";

import {
  archiveCase,
  applyLeadAction,
  applyFindingDisposition,
  createCaseFromInput,
  getCaseReviewData,
  listCaseEvents,
  listCases,
  startCase,
  submitAnalystReviewDecision
} from "../src/server/cases/service";

describe("case service", () => {
  it("creates a case and derives review data", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "AI Solutions",
          entityType: "organization",
          jurisdiction: "GB",
          mode: "quick_screen"
        },
        testDb.prisma
      );

      expect(created.caseRecord.status).toBe("draft");

      const review = await getCaseReviewData(created.caseRecord.id, testDb.prisma);
      expect(review?.screeningProfile.policyVersion).toBe("policy.v2");
      expect(review?.screeningProfile.activeSources.map((source) => source.id)).toEqual([
        "ofac-sdn",
        "ofac-cons",
        "us-bis-denied"
      ]);
      expect(review?.groupedResults[0]?.title).toBe("Match candidates");
    } finally {
      await testDb.cleanup();
    }
  });

  it("queues a case for workflow", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Prime AI Solutions",
          entityType: "organization",
          jurisdiction: "GB",
          mode: "quick_screen"
        },
        testDb.prisma
      );

      const queued = await startCase(created.caseRecord.id, testDb.prisma);
      expect(queued.status).toBe("queued");
    } finally {
      await testDb.cleanup();
    }
  });

  it("archives a case and excludes it from the default case list", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Archive Me Ltd",
          entityType: "organization",
          jurisdiction: "GB",
          mode: "quick_screen"
        },
        testDb.prisma
      );

      expect((await listCases(testDb.prisma)).map((item) => item.id)).toContain(
        created.caseRecord.id
      );

      const archived = await archiveCase(created.caseRecord.id, testDb.prisma);
      expect(archived.isArchived).toBe(true);

      expect((await listCases(testDb.prisma)).map((item) => item.id)).not.toContain(
        created.caseRecord.id
      );

      const events = await listCaseEvents(created.caseRecord.id, testDb.prisma);
      expect(events.some((event) => event.eventType === "case_archived")).toBe(true);
    } finally {
      await testDb.cleanup();
    }
  });

  it("records finding dispositions and analyst review decisions", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Michael Kuajien",
          entityType: "person",
          jurisdiction: "KE",
          dateOfBirth: "1979-01-01",
          mode: "enhanced_dd"
        },
        testDb.prisma
      );

      const finding = await createFinding(testDb.prisma, {
        id: "finding-1",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        category: "sanctions",
        status: "system_generated",
        evidenceTier: "tier_1",
        title: "OFAC SDN hit",
        summary: "Potential confirmed hit requiring analyst review.",
        sourceRefs: ["ofac-sdn"],
        artifactRefs: [],
        relatedMatchCandidateIds: ["candidate-1"],
        relatedOwnershipEdgeIds: [],
        createdBy: "system",
        createdAt: "2026-04-11T00:00:00.000Z"
      });

      await createRiskDecision(testDb.prisma, {
        id: "risk-1",
        caseId: created.caseRecord.id,
        policyVersion: created.caseRecord.policyVersion,
        rating: "high",
        decisionType: "suggested_rating",
        ruleId: "available-data-policy.high",
        ruleInputs: {},
        output: { rating: "high" },
        rationale: "Rules suggest escalation.",
        relatedFindingIds: [finding.id],
        relatedMatchCandidateIds: ["candidate-1"],
        relatedOwnershipEdgeIds: [],
        relatedSourceCoverageIds: [],
        createdAt: "2026-04-11T00:00:00.000Z",
        createdBy: "rules"
      });

      const disposedFinding = await applyFindingDisposition(
        created.caseRecord.id,
        finding.id,
        {
          action: "confirm",
          reasonCode: "matched-identifiers",
          note: "Confirmed after reviewing the evidence."
        },
        testDb.prisma
      );

      expect(disposedFinding.status).toBe("analyst_confirmed");
      expect(disposedFinding.dispositionReasonCode).toBe("matched-identifiers");

      const reviewDecision = await submitAnalystReviewDecision(
        created.caseRecord.id,
        {
          rating: "high",
          reasonCode: "manual-review-complete",
          rationale: "Analyst agrees with the suggested rating."
        },
        testDb.prisma
      );

      expect(reviewDecision.caseRecord.status).toBe("ready_for_final_review");
      expect(reviewDecision.caseRecord.finalRiskRating).toBe("high");
      expect(reviewDecision.riskDecision.decisionType).toBe("final_analyst_rating");
    } finally {
      await testDb.cleanup();
    }
  });

  it("blocks low analyst review decisions while findings remain unresolved", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Michael Kuajien",
          entityType: "person",
          jurisdiction: "KE",
          dateOfBirth: "1979-01-01",
          mode: "enhanced_dd"
        },
        testDb.prisma
      );

      await createFinding(testDb.prisma, {
        id: "finding-2",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        category: "identity_ambiguity",
        status: "system_generated",
        evidenceTier: "tier_2",
        title: "Possible OFAC candidate",
        summary: "Still awaiting analyst review.",
        sourceRefs: ["ofac-cons"],
        artifactRefs: [],
        relatedMatchCandidateIds: ["candidate-2"],
        relatedOwnershipEdgeIds: [],
        createdBy: "system",
        createdAt: "2026-04-11T00:00:00.000Z"
      });

      await expect(
        submitAnalystReviewDecision(
          created.caseRecord.id,
          {
            rating: "low",
            reasonCode: "manual-clear",
            rationale: "Trying to clear despite unresolved findings."
          },
          testDb.prisma
        )
      ).rejects.toThrow(
        "Low risk requires every material finding to be dismissed by an analyst."
      );
    } finally {
      await testDb.cleanup();
    }
  });

  it("verifies, dismisses, and converts leads into canonical records", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Acme Limited",
          entityType: "organization",
          jurisdiction: "GB",
          mode: "enhanced_dd"
        },
        testDb.prisma
      );

      const leadToVerify = await createLead(testDb.prisma, {
        id: "lead-verify",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "official_registry",
        title: "Companies House profile",
        url: "https://find-and-update.company-information.service.gov.uk/company/12345678",
        sourceDomain: "find-and-update.company-information.service.gov.uk",
        jurisdictionHint: "GB",
        discoveredBy: "agent",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      });

      const verifiedLead = await applyLeadAction(
        created.caseRecord.id,
        leadToVerify.id,
        {
          action: "verify",
          verificationOutcome: "confirmed_source",
          note: "Confirmed against the official registry."
        },
        testDb.prisma
      );
      expect(verifiedLead.lead.status).toBe("verified");
      expect(verifiedLead.lead.verificationOutcome).toBe("confirmed_source");

      const leadToDismiss = await createLead(testDb.prisma, {
        id: "lead-dismiss",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "corporate_event",
        title: "Irrelevant press mention",
        url: "https://news.example.com/irrelevant",
        sourceDomain: "news.example.com",
        discoveredBy: "tavily_search",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      });

      const dismissedLead = await applyLeadAction(
        created.caseRecord.id,
        leadToDismiss.id,
        {
          action: "dismiss",
          verificationOutcome: "not_relevant",
          note: "This mention is unrelated to the counterparty."
        },
        testDb.prisma
      );
      expect(dismissedLead.lead.status).toBe("dismissed");
      expect(dismissedLead.lead.verificationOutcome).toBe("not_relevant");

      const leadToFinding = await createLead(testDb.prisma, {
        id: "lead-finding",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "adverse_media",
        title: "Adverse media alert",
        summary: "A corruption investigation was reported.",
        url: "https://news.example.com/corruption",
        sourceDomain: "news.example.com",
        discoveredBy: "tavily_search",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      });

      const findingConversion = await applyLeadAction(
        created.caseRecord.id,
        leadToFinding.id,
        {
          action: "convert",
          targetType: "finding",
          verificationOutcome: "confirmed_source",
          note: "This should be tracked as a finding.",
          category: "adverse_media",
          evidenceTier: "tier_2"
        },
        testDb.prisma
      );
      expect(findingConversion.lead.status).toBe("converted");
      expect(findingConversion.lead.convertedToType).toBe("finding");

      const createdFinding = await testDb.prisma.finding.findUnique({
        where: { id: String(findingConversion.convertedRecord?.id) }
      });
      expect(createdFinding?.title).toBe("Adverse media alert");

      const leadToSubject = await createLead(testDb.prisma, {
        id: "lead-subject",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "possible_related_party",
        title: "John Smith",
        summary: "Potential director discovered on the company website.",
        url: "https://acme.example/team",
        sourceDomain: "acme.example",
        discoveredBy: "agent",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      });

      const subjectConversion = await applyLeadAction(
        created.caseRecord.id,
        leadToSubject.id,
        {
          action: "convert",
          targetType: "subject",
          verificationOutcome: "confirmed_source",
          note: "Verified as a director from the official team page.",
          role: "director",
          entityType: "person",
          displayName: "John Smith",
          legalName: "John Smith",
          jurisdiction: "GB"
        },
        testDb.prisma
      );
      expect(subjectConversion.lead.convertedToType).toBe("subject");

      const createdSubject = await testDb.prisma.caseSubject.findUnique({
        where: { id: String(subjectConversion.convertedRecord?.id) }
      });
      expect(createdSubject?.displayName).toBe("John Smith");

      const leadToCoverage = await createLead(testDb.prisma, {
        id: "lead-coverage",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "official_registry",
        title: "OFAC registry searched",
        url: "https://ofac.treasury.gov",
        sourceDomain: "ofac.treasury.gov",
        discoveredBy: "agent",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      });

      const coverageConversion = await applyLeadAction(
        created.caseRecord.id,
        leadToCoverage.id,
        {
          action: "convert",
          targetType: "source_coverage",
          verificationOutcome: "confirmed_source",
          note: "Registry search completed with no material result.",
          sourceDefinitionId: "ofac-sdn",
          coverageState: "searched_no_result",
          requiredByPolicy: true,
          blocksFinalLowRisk: false
        },
        testDb.prisma
      );
      expect(coverageConversion.lead.convertedToType).toBe("source_coverage");

      const createdCoverage = await testDb.prisma.sourceCoverage.findUnique({
        where: { id: String(coverageConversion.convertedRecord?.id) }
      });
      expect(createdCoverage?.sourceDefinitionId).toBe("ofac-sdn");
      expect(createdCoverage?.coverageState).toBe("searched_no_result");
    } finally {
      await testDb.cleanup();
    }
  });

  it("blocks low analyst review decisions while leads remain unresolved", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Acme Limited",
          entityType: "organization",
          jurisdiction: "GB",
          mode: "enhanced_dd"
        },
        testDb.prisma
      );

      await createLead(testDb.prisma, {
        id: "lead-unresolved",
        caseId: created.caseRecord.id,
        subjectId: created.primarySubject.id,
        leadType: "official_registry",
        title: "Registry candidate",
        url: "https://find-and-update.company-information.service.gov.uk/company/12345678",
        sourceDomain: "find-and-update.company-information.service.gov.uk",
        discoveredBy: "agent",
        discoveredAt: "2026-04-11T00:00:00.000Z",
        status: "needs_follow_up",
        artifactRefs: [],
        sourceRefs: []
      });

      await expect(
        submitAnalystReviewDecision(
          created.caseRecord.id,
          {
            rating: "low",
            reasonCode: "manual-clear",
            rationale: "Trying to clear despite unresolved lead."
          },
          testDb.prisma
        )
      ).rejects.toThrow(
        "Low risk requires every material lead to be dismissed, converted, or fully verified."
      );
    } finally {
      await testDb.cleanup();
    }
  });
});
