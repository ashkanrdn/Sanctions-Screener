import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import {
  createCase,
  getCaseSubjectById,
  createCaseSubject,
  createMatchCandidate,
  createTestPrisma
} from "@aml-dd/db";

import { executeDeepInvestigation } from "../src/jobs/investigation-executor";

describe("deep investigation graceful degradation", () => {
  let cleanup: (() => Promise<void>) | undefined;
  let originalGeminiKey: string | undefined;
  let originalGoogleKey: string | undefined;
  let originalAgentMode: string | undefined;

  afterEach(async () => {
    if (originalGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    }

    if (originalGoogleKey === undefined) {
      delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    } else {
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = originalGoogleKey;
    }

    if (originalAgentMode === undefined) {
      delete process.env.AML_DD_AGENT_MODE;
    } else {
      process.env.AML_DD_AGENT_MODE = originalAgentMode;
    }

    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("records an unavailable event instead of throwing when Gemini is not configured", async () => {
    originalGeminiKey = process.env.GEMINI_API_KEY;
    originalGoogleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    originalAgentMode = process.env.AML_DD_AGENT_MODE;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    process.env.AML_DD_AGENT_MODE = "auto";

    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const caseId = randomUUID();
    const subjectId = randomUUID();
    const now = "2026-04-11T00:00:00.000Z";

    await createCase(testDb.prisma, {
      id: caseId,
      status: "investigating",
      ownerUserId: "user-analyst-1",
      mode: "enhanced_dd",
      policyVersion: "policy.v2",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      currentPhase: "deep_investigation",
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
      aliases: [],
      jurisdiction: "GB"
    });

    await testDb.prisma.sourceSnapshot.create({
      data: {
        id: "snapshot-grey-zone",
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
      sourceSnapshotId: "snapshot-grey-zone",
      sourceEntityId: "entity-1",
      queryVariant: "Grey Zone Trading Ltd.",
      matchState: "possible_hit",
      reasoningLevel: "alias_compatible",
      scores: { overall: 0.94 },
      matchedFields: { name: "Grey Zone Trading Ltd." },
      conflictingFields: {},
      missingFields: [],
      assessmentSummary: "Possible hit requiring deeper investigation.",
      recommendedAction: "analyst_review",
      assessedBy: "rules",
      assessedAt: now
    });

    const subject = await getCaseSubjectById(testDb.prisma, subjectId);
    if (!subject) {
      throw new Error("Expected seeded subject");
    }

    await executeDeepInvestigation(testDb.prisma as never, caseId, subject);

    const [events, reports] = await Promise.all([
      testDb.prisma.caseEvent.findMany({
        where: { caseId },
        orderBy: { createdAt: "asc" }
      }),
      testDb.prisma.investigationReport.findMany({
        where: { caseId }
      })
    ]);

    expect(events.map((event) => event.eventType)).toContain("deep_investigation_unavailable");
    expect(reports).toHaveLength(0);
  });
});
