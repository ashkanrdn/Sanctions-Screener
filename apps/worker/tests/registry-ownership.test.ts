import { afterEach, describe, expect, it } from "vitest";

import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("registry_ownership_pass — Companies House linked subjects", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = undefined;
    }
  });

  it("creates linked officer CaseSubject records and OwnershipEdges for UK company with CH number", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const { randomUUID } = await import("node:crypto");
    const now = new Date().toISOString();
    const caseId = randomUUID();
    const subjectId = randomUUID();

    await createCase(testDb.prisma, {
      id: caseId,
      status: "queued",
      ownerUserId: "user-analyst-1",
      mode: "enhanced_dd",
      policyVersion: "policy.v2",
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
      displayName: "HSBC Holdings PLC",
      legalName: "HSBC HOLDINGS PLC",
      aliases: [],
      jurisdiction: "GB",
      registrationNumber: "00445790"
    });

    // Tick 1: queued→investigating (phase=identity_variant_preparation)
    // Tick 2: run identity_variant_preparation → core_sanctions_screening
    // Tick 3: run core_sanctions_screening → registry_ownership_pass
    // Tick 4: run registry_ownership_pass
    for (let i = 0; i < 4; i += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const linkedSubjects = await testDb.prisma.caseSubject.findMany({
      where: {
        caseId,
        role: { in: ["director", "officer"] }
      }
    });

    // Fixture has 2 active directors (Quinn, Elhedery)
    expect(linkedSubjects.length).toBeGreaterThanOrEqual(1);
    expect(linkedSubjects.every((s) => s.entityType === "person")).toBe(true);

    const edges = await testDb.prisma.ownershipEdge.findMany({
      where: { caseId }
    });

    expect(edges.length).toBeGreaterThanOrEqual(1);
    expect(edges.every((e) => e.fromSubjectId === subjectId)).toBe(true);
    expect(edges.every((e) => e.verificationState === "candidate_lead")).toBe(true);

    const events = await testDb.prisma.caseEvent.findMany({
      where: { caseId, eventType: "registry_linked_parties_resolved" }
    });
    expect(events.length).toBeGreaterThanOrEqual(1);
  });

  it("skips CH lookup for persons without registrationNumber", async () => {
    const testDb = await createTestPrisma();
    cleanup = testDb.cleanup;

    const { randomUUID } = await import("node:crypto");
    const now = new Date().toISOString();
    const caseId = randomUUID();
    const subjectId = randomUUID();

    await createCase(testDb.prisma, {
      id: caseId,
      status: "queued",
      ownerUserId: "user-analyst-1",
      mode: "enhanced_dd",
      policyVersion: "policy.v2",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    await createCaseSubject(testDb.prisma, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: "person",
      displayName: "Jane Smith",
      legalName: "Jane Smith",
      aliases: []
    });

    for (let i = 0; i < 4; i += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const linkedSubjects = await testDb.prisma.caseSubject.findMany({
      where: { caseId, role: { in: ["director", "officer", "ubo"] } }
    });
    expect(linkedSubjects.length).toBe(0);

    const edges = await testDb.prisma.ownershipEdge.findMany({ where: { caseId } });
    expect(edges.length).toBe(0);
  });
});
