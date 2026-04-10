import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  appendCaseEvent,
  createCase,
  createCaseSubject,
  createLead,
  createFinding,
  createMatchCandidate,
  createOwnershipEdge,
  createRiskDecision,
  createSourceCoverage,
  createTestPrisma,
  getCaseById,
  getCaseSubjectById,
  getLeadById,
  getFindingById,
  getMatchCandidateById,
  getOwnershipEdgeById,
  getRiskDecisionById,
  getSourceCoverageById
} from "../src";

const now = "2026-04-09T00:00:00.000Z";

describe("db persistence", () => {
  let prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"];
  let cleanup: Awaited<ReturnType<typeof createTestPrisma>>["cleanup"] = async () => {};

  beforeEach(async () => {
    const testDb = await createTestPrisma();
    prisma = testDb.prisma;
    cleanup = testDb.cleanup;
  });

  afterEach(async () => {
    await cleanup();
  });

  it("persists a case and case event", async () => {
    const caseId = randomUUID();
    const subjectId = randomUUID();

    await createCase(prisma, {
      id: caseId,
      status: "draft",
      ownerUserId: "user-analyst-1",
      mode: "quick_screen",
      policyVersion: "policy.v1",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    const found = await getCaseById(prisma, caseId);
    expect(found?.id).toBe(caseId);

    const event = await appendCaseEvent(prisma, {
      id: randomUUID(),
      caseId,
      actorType: "system",
      eventType: "case_created",
      summary: "Case created",
      payload: {},
      createdAt: now
    });

    expect(event.eventType).toBe("case_created");
  });

  it("persists core M1 resources", async () => {
    const caseId = randomUUID();
    const primarySubjectId = randomUUID();
    const linkedSubjectId = randomUUID();
    const sourceDefinitionId = randomUUID();
    const sourceSnapshotId = randomUUID();

    await prisma.sourceDefinition.create({
      data: {
        id: sourceDefinitionId,
        name: "OFAC SDN",
        sourceType: "sanctions_list"
      }
    });
    await prisma.sourceSnapshot.create({
      data: {
        id: sourceSnapshotId,
        sourceDefinitionId,
        fetchedAt: new Date(now),
        status: "available",
        metadata: "{}"
      }
    });

    await createCase(prisma, {
      id: caseId,
      status: "draft",
      ownerUserId: "user-analyst-1",
      mode: "quick_screen",
      policyVersion: "policy.v1",
      primarySubjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    const subject = await createCaseSubject(prisma, {
      id: linkedSubjectId,
      caseId,
      role: "linked_entity",
      entityType: "organization",
      displayName: "ACME LIMITED",
      aliases: ["ACME LTD"]
    });
    expect((await getCaseSubjectById(prisma, linkedSubjectId))?.id).toBe(subject.id);

    const lead = await createLead(prisma, {
      id: randomUUID(),
      caseId,
      subjectId: linkedSubjectId,
      leadType: "official_registry",
      title: "Companies House profile",
      url: "https://example.test/ch",
      sourceDomain: "example.test",
      discoveredBy: "google_api",
      discoveredAt: now,
      status: "new",
      artifactRefs: [],
      sourceRefs: [sourceDefinitionId]
    });
    expect((await getLeadById(prisma, lead.id))?.title).toBe(lead.title);

    const finding = await createFinding(prisma, {
      id: randomUUID(),
      caseId,
      subjectId: linkedSubjectId,
      category: "source_gap",
      status: "system_generated",
      evidenceTier: "not_applicable",
      title: "Ownership gap",
      summary: "PSC register unresolved",
      sourceRefs: [sourceDefinitionId],
      artifactRefs: [],
      relatedMatchCandidateIds: [],
      relatedOwnershipEdgeIds: [],
      createdBy: "system",
      createdAt: now
    });
    expect((await getFindingById(prisma, finding.id))?.id).toBe(finding.id);

    const candidate = await createMatchCandidate(prisma, {
      id: randomUUID(),
      caseId,
      subjectId: linkedSubjectId,
      sourceListId: "ofac-sdn",
      sourceSnapshotId,
      sourceEntityId: "entity-1",
      queryVariant: "ACME LTD",
      matchState: "inconclusive",
      reasoningLevel: "insufficient_data",
      scores: { name: 0.81 },
      matchedFields: {},
      conflictingFields: {},
      missingFields: ["registrationNumber"],
      assessmentSummary: "Insufficient identifiers",
      recommendedAction: "gather_more_identifiers",
      assessedBy: "rules",
      assessedAt: now
    });
    expect((await getMatchCandidateById(prisma, candidate.id))?.id).toBe(
      candidate.id
    );

    const edge = await createOwnershipEdge(prisma, {
      id: randomUUID(),
      caseId,
      fromSubjectId: linkedSubjectId,
      toSubjectId: primarySubjectId,
      relationshipType: "shareholder",
      verificationState: "confirmed",
      percentage: 51,
      percentageBasis: "direct",
      evidenceTier: "tier_1",
      sourceRefs: [sourceDefinitionId],
      artifactRefs: []
    });
    expect((await getOwnershipEdgeById(prisma, edge.id))?.percentage).toBe(51);

    const coverage = await createSourceCoverage(prisma, {
      id: randomUUID(),
      caseId,
      sourceDefinitionId,
      sourceSnapshotId,
      coverageState: "found_result",
      requiredByPolicy: true,
      blocksFinalLowRisk: false,
      searchedAt: now,
      querySummary: "ACME LIMITED",
      variantsUsed: ["ACME LIMITED"],
      artifactRefs: []
    });
    expect((await getSourceCoverageById(prisma, coverage.id))?.coverageState).toBe(
      "found_result"
    );

    const decision = await createRiskDecision(prisma, {
      id: randomUUID(),
      caseId,
      policyVersion: "policy.v1",
      rating: "incomplete",
      decisionType: "low_blocker",
      ruleId: "missing-ownership-proof",
      ruleInputs: { coverageState: "found_result" },
      output: { blocked: true },
      rationale: "Ownership evidence remains incomplete.",
      relatedFindingIds: [finding.id],
      relatedMatchCandidateIds: [candidate.id],
      relatedOwnershipEdgeIds: [edge.id],
      relatedSourceCoverageIds: [coverage.id],
      createdAt: now,
      createdBy: "rules"
    });
    expect((await getRiskDecisionById(prisma, decision.id))?.ruleId).toBe(
      "missing-ownership-proof"
    );
  });
});
