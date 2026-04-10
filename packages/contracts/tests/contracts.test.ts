import { describe, expect, it } from "vitest";

import {
  caseSchema,
  caseSubjectSchema,
  evidenceArtifactSchema,
  findingSchema,
  leadSchema,
  matchCandidateSchema,
  ownershipEdgeSchema,
  reportSchema,
  riskDecisionSchema,
  sourceCoverageSchema,
  sourceDefinitionSchema,
  sourceSnapshotSchema
} from "../src";

const now = "2026-04-09T00:00:00.000Z";

describe("contracts", () => {
  it("parses core schemas", () => {
    expect(
      caseSchema.parse({
        id: "case-1",
        status: "draft",
        ownerUserId: "user-1",
        mode: "quick_screen",
        policyVersion: "policy.v1",
        primarySubjectId: "subject-1",
        analystOverrideApplied: false,
        createdAt: now,
        updatedAt: now
      }).status
    ).toBe("draft");

    expect(
      caseSubjectSchema.parse({
        id: "subject-1",
        caseId: "case-1",
        role: "primary_subject",
        entityType: "organization",
        displayName: "ACME LTD",
        aliases: []
      }).entityType
    ).toBe("organization");

    expect(
      leadSchema.parse({
        id: "lead-1",
        caseId: "case-1",
        leadType: "official_registry",
        title: "Companies House profile",
        url: "https://find-and-update.company-information.service.gov.uk",
        sourceDomain: "service.gov.uk",
        discoveredBy: "google_api",
        discoveredAt: now,
        status: "new",
        artifactRefs: [],
        sourceRefs: []
      }).leadType
    ).toBe("official_registry");

    expect(
      findingSchema.parse({
        id: "finding-1",
        caseId: "case-1",
        category: "source_gap",
        status: "system_generated",
        evidenceTier: "not_applicable",
        title: "Ownership gap",
        summary: "No PSC data confirmed",
        sourceRefs: [],
        artifactRefs: [],
        relatedMatchCandidateIds: [],
        relatedOwnershipEdgeIds: [],
        createdBy: "system",
        createdAt: now
      }).title
    ).toBe("Ownership gap");

    expect(
      matchCandidateSchema.parse({
        id: "match-1",
        caseId: "case-1",
        subjectId: "subject-1",
        sourceListId: "ofac-sdn",
        sourceSnapshotId: "snapshot-1",
        sourceEntityId: "entity-1",
        queryVariant: "ACME LTD",
        matchState: "possible_hit",
        reasoningLevel: "fuzzy_name_only",
        scores: { name: 0.78 },
        matchedFields: {},
        conflictingFields: {},
        missingFields: ["registrationNumber"],
        assessmentSummary: "Potential fuzzy match",
        recommendedAction: "analyst_review",
        assessedBy: "rules",
        assessedAt: now
      }).matchState
    ).toBe("possible_hit");

    expect(
      ownershipEdgeSchema.parse({
        id: "edge-1",
        caseId: "case-1",
        fromSubjectId: "subject-owner",
        toSubjectId: "subject-1",
        relationshipType: "shareholder",
        verificationState: "confirmed",
        percentage: 51,
        percentageBasis: "direct",
        evidenceTier: "tier_1",
        sourceRefs: [],
        artifactRefs: []
      }).percentage
    ).toBe(51);

    expect(
      sourceDefinitionSchema.parse({
        id: "source-1",
        name: "OFAC SDN",
        sourceType: "sanctions_list"
      }).name
    ).toBe("OFAC SDN");

    expect(
      sourceSnapshotSchema.parse({
        id: "snapshot-1",
        sourceDefinitionId: "source-1",
        fetchedAt: now,
        status: "available"
      }).status
    ).toBe("available");

    expect(
      evidenceArtifactSchema.parse({
        id: "artifact-1",
        artifactType: "api_response",
        accessLevel: "normal"
      }).artifactType
    ).toBe("api_response");

    expect(
      sourceCoverageSchema.parse({
        id: "coverage-1",
        caseId: "case-1",
        sourceDefinitionId: "source-1",
        coverageState: "not_searched",
        requiredByPolicy: true,
        blocksFinalLowRisk: false
      }).coverageState
    ).toBe("not_searched");

    expect(
      riskDecisionSchema.parse({
        id: "decision-1",
        caseId: "case-1",
        policyVersion: "policy.v1",
        rating: "incomplete",
        decisionType: "low_blocker",
        ruleId: "missing-source",
        ruleInputs: {},
        output: {},
        rationale: "Coverage is incomplete",
        createdAt: now,
        createdBy: "rules"
      }).rating
    ).toBe("incomplete");

    expect(
      reportSchema.parse({
        id: "report-1",
        caseId: "case-1",
        version: 1,
        status: "draft",
        canonicalPayload: {},
        generatedFormats: ["json"],
        generatedAt: now,
        generatedBy: "system"
      }).status
    ).toBe("draft");
  });
});
