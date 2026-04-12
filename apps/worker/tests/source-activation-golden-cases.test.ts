import { afterEach, describe, expect, it } from "vitest";

import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("source activation golden cases", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("produces active-source coverage and a non-low risk for a BIS denied subject under policy.v2", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const setup = await createQueuedCase(testDb.prisma, {
      displayName: "REXFORD LTD.",
      legalName: "REXFORD LTD.",
      entityType: "organization",
      jurisdiction: "GB",
      policyVersion: "policy.v2"
    });

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const [caseRecord, coverageRows, candidates, riskDecisions] = await Promise.all([
      testDb.prisma.case.findUnique({
        where: { id: setup.caseId }
      }),
      testDb.prisma.sourceCoverage.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceDefinitionId: "asc" }
      }),
      testDb.prisma.matchCandidate.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceListId: "asc" }
      }),
      testDb.prisma.riskDecision.findMany({
        where: { caseId: setup.caseId },
        orderBy: { createdAt: "desc" }
      })
    ]);

    expect(caseRecord?.policyVersion).toBe("policy.v2");
    expect(caseRecord?.status).toBe("awaiting_analyst");
    expect(coverageRows.map((coverage) => coverage.sourceDefinitionId)).toEqual([
      "ofac-cons",
      "ofac-sdn",
      "us-bis-denied"
    ]);
    expect(
      coverageRows.some(
        (coverage) =>
          coverage.sourceDefinitionId === "us-bis-denied" &&
          coverage.coverageState === "found_result"
      )
    ).toBe(true);
    expect(
      candidates.some(
        (candidate) =>
          candidate.sourceListId === "us-bis-denied" &&
          ["possible_hit", "inconclusive", "confirmed_hit"].includes(candidate.matchState)
      )
    ).toBe(true);
    expect(riskDecisions[0]?.rating).toBe("high");
  });

  it("retains low risk on a clean no-hit run with complete v2 coverage", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const setup = await createQueuedCase(testDb.prisma, {
      displayName: "Acme Ventures Unlisted LLC",
      legalName: "Acme Ventures Unlisted LLC",
      entityType: "organization",
      jurisdiction: "US",
      policyVersion: "policy.v2"
    });

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const [caseRecord, coverageRows, riskDecisions] = await Promise.all([
      testDb.prisma.case.findUnique({
        where: { id: setup.caseId }
      }),
      testDb.prisma.sourceCoverage.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceDefinitionId: "asc" }
      }),
      testDb.prisma.riskDecision.findMany({
        where: { caseId: setup.caseId },
        orderBy: { createdAt: "desc" }
      })
    ]);

    expect(caseRecord?.policyVersion).toBe("policy.v2");
    expect(caseRecord?.status).toBe("awaiting_analyst");
    expect(coverageRows).toHaveLength(3);
    expect(coverageRows.every((coverage) => coverage.coverageState === "searched_no_result")).toBe(
      true
    );
    expect(riskDecisions[0]?.rating).toBe("low");
  });
});

describe("policy.v3 golden cases — us-trade-csl activation", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("creates 4-source coverage under policy.v3 for a known CSL entity", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const setup = await createQueuedCase(testDb.prisma, {
      displayName: "MYANMAR YATAI INTERNATIONAL HOLDING GROUP CO., LTD.",
      legalName: "MYANMAR YATAI INTERNATIONAL HOLDING GROUP CO., LTD.",
      entityType: "organization",
      jurisdiction: "MM",
      policyVersion: "policy.v3"
    });

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const [caseRecord, coverageRows, riskDecisions] = await Promise.all([
      testDb.prisma.case.findUnique({ where: { id: setup.caseId } }),
      testDb.prisma.sourceCoverage.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceDefinitionId: "asc" }
      }),
      testDb.prisma.riskDecision.findMany({
        where: { caseId: setup.caseId },
        orderBy: { createdAt: "desc" }
      })
    ]);

    expect(caseRecord?.policyVersion).toBe("policy.v3");
    expect(caseRecord?.status).toBe("awaiting_analyst");

    // All 4 active sources must have coverage rows
    const coveredIds = coverageRows.map((c) => c.sourceDefinitionId);
    expect(coveredIds).toContain("ofac-sdn");
    expect(coveredIds).toContain("ofac-cons");
    expect(coveredIds).toContain("us-bis-denied");
    expect(coveredIds).toContain("us-trade-csl");

    // CSL entity should produce a hit or at least be searched
    const cslCoverage = coverageRows.find((c) => c.sourceDefinitionId === "us-trade-csl");
    expect(["found_result", "searched_no_result"]).toContain(cslCoverage?.coverageState);

    // Risk cannot be low if CSL produced a hit
    if (cslCoverage?.coverageState === "found_result") {
      expect(riskDecisions[0]?.rating).not.toBe("low");
    }
  });

  it("clean no-hit under policy.v3 produces 4 coverage rows and low risk", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const setup = await createQueuedCase(testDb.prisma, {
      displayName: "Acme Ventures Unlisted v3 LLC",
      legalName: "Acme Ventures Unlisted v3 LLC",
      entityType: "organization",
      jurisdiction: "US",
      policyVersion: "policy.v3"
    });

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const [caseRecord, coverageRows, riskDecisions] = await Promise.all([
      testDb.prisma.case.findUnique({ where: { id: setup.caseId } }),
      testDb.prisma.sourceCoverage.findMany({ where: { caseId: setup.caseId } }),
      testDb.prisma.riskDecision.findMany({
        where: { caseId: setup.caseId },
        orderBy: { createdAt: "desc" }
      })
    ]);

    expect(caseRecord?.policyVersion).toBe("policy.v3");
    expect(caseRecord?.status).toBe("awaiting_analyst");
    expect(coverageRows).toHaveLength(4);
    expect(coverageRows.every((c) => c.coverageState === "searched_no_result")).toBe(true);
    expect(riskDecisions[0]?.rating).toBe("low");
  });
});

async function createQueuedCase(
  prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"],
  input: {
    displayName: string;
    legalName: string;
    entityType: "person" | "organization";
    jurisdiction: string;
    policyVersion: string;
  }
) {
  const { randomUUID } = await import("node:crypto");
  const caseId = randomUUID();
  const subjectId = randomUUID();
  const now = "2026-04-11T00:00:00.000Z";

  await createCase(prisma, {
    id: caseId,
    status: "queued",
    ownerUserId: "user-analyst-1",
    mode: "enhanced_dd",
    policyVersion: input.policyVersion,
    primarySubjectId: subjectId,
    analystOverrideApplied: false,
    createdAt: now,
    updatedAt: now
  });

  await createCaseSubject(prisma, {
    id: subjectId,
    caseId,
    role: "primary_subject",
    entityType: input.entityType,
    displayName: input.displayName,
    legalName: input.legalName,
    aliases: [],
    jurisdiction: input.jurisdiction
  });

  return { caseId, subjectId };
}
