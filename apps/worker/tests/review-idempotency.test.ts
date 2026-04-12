import { afterEach, describe, expect, it } from "vitest";

import { createTestPrisma } from "@aml-dd/db";

import { createCaseFromInput, startCase } from "../../web/src/server/cases/service";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("review artifact idempotency", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("does not duplicate review artifacts after the case reaches analyst review", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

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

    await startCase(created.caseRecord.id, testDb.prisma);

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const beforeCounts = await collectRuleArtifactCounts(testDb.prisma, created.caseRecord.id);
    const caseBefore = await testDb.prisma.case.findUnique({
      where: { id: created.caseRecord.id }
    });

    expect(caseBefore?.status).toBe("awaiting_analyst");
    expect(caseBefore?.currentPhase).toBe("analyst_review");
    expect(beforeCounts.matchCandidates).toBeGreaterThan(0);
    expect(beforeCounts.findings).toBeGreaterThan(0);
    expect(beforeCounts.sourceCoverage).toBeGreaterThan(0);
    expect(beforeCounts.ruleRiskDecisions).toBeGreaterThan(0);

    for (let index = 0; index < 3; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const afterCounts = await collectRuleArtifactCounts(testDb.prisma, created.caseRecord.id);
    const caseAfter = await testDb.prisma.case.findUnique({
      where: { id: created.caseRecord.id }
    });

    expect(caseAfter?.status).toBe("awaiting_analyst");
    expect(caseAfter?.currentPhase).toBe("analyst_review");
    expect(afterCounts).toEqual(beforeCounts);
  });
});

async function collectRuleArtifactCounts(
  prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"],
  caseId: string
) {
  const [matchCandidates, findings, sourceCoverage, ruleRiskDecisions] = await Promise.all([
    prisma.matchCandidate.count({
      where: { caseId }
    }),
    prisma.finding.count({
      where: { caseId }
    }),
    prisma.sourceCoverage.count({
      where: { caseId }
    }),
    prisma.riskDecision.count({
      where: {
        caseId,
        createdBy: "rules"
      }
    })
  ]);

  return {
    matchCandidates,
    findings,
    sourceCoverage,
    ruleRiskDecisions
  };
}
