import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

describe("review closure boundary", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    vi.resetModules();
    vi.doUnmock("../src/jobs/sanctions-executor");

    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("reaches analyst review when registry and OSINT phases are treated as non-blocking", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const executedPhases: string[] = [];

    vi.doMock("../src/jobs/sanctions-executor", () => ({
      executeCasePhase: vi.fn(async (_db, caseRecord: { currentPhase: string | null }) => {
        if (caseRecord.currentPhase) {
          executedPhases.push(caseRecord.currentPhase);
        }
      })
    }));

    const { runCaseWorkflowTick } = await import("../src/jobs/case-runner");

    const caseId = randomUUID();
    const subjectId = randomUUID();
    const now = "2026-04-11T00:00:00.000Z";

    await createCase(testDb.prisma, {
      id: caseId,
      status: "queued",
      ownerUserId: "user-analyst-1",
      mode: "enhanced_dd",
      policyVersion: "policy.v1",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    await createCaseSubject(testDb.prisma, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: "organization",
      displayName: "Acme Limited",
      legalName: "Acme Limited",
      aliases: [],
      jurisdiction: "GB"
    });

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const caseRecord = await testDb.prisma.case.findUnique({
      where: { id: caseId }
    });
    const events = await testDb.prisma.caseEvent.findMany({
      where: { caseId },
      orderBy: { createdAt: "asc" }
    });

    expect(caseRecord?.status).toBe("awaiting_analyst");
    expect(caseRecord?.currentPhase).toBe("analyst_review");
    expect(executedPhases).toEqual([
      "identity_variant_preparation",
      "core_sanctions_screening",
      "registry_ownership_pass",
      "osint_enrichment",
      "risk_rule_evaluation",
      "deep_investigation"
    ]);
    expect(events.map((event) => event.eventType)).toEqual(
      expect.arrayContaining([
        "phase_started",
        "awaiting_analyst"
      ])
    );
  });
});
