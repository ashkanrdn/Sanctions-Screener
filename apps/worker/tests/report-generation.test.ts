import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

import { generateCaseReport } from "../src/jobs/report-generator";

describe("generateCaseReport", () => {
  let testDb: Awaited<ReturnType<typeof createTestPrisma>>;
  let caseId: string;

  beforeEach(async () => {
    testDb = await createTestPrisma();

    const now = new Date().toISOString();
    caseId = randomUUID();
    const subjectId = randomUUID();

    await createCase(testDb.prisma, {
      id: caseId,
      status: "finalized",
      ownerUserId: "user-analyst-1",
      mode: "quick_screen",
      policyVersion: "policy.v2",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      currentPhase: "analyst_review",
      riskRating: "low",
      createdAt: now,
      updatedAt: now
    });

    await createCaseSubject(testDb.prisma, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: "person",
      displayName: "Jane Report",
      aliases: []
    });
  });

  afterEach(async () => {
    await testDb.cleanup();
  });

  it("generates a report with correct shape", async () => {
    const report = await generateCaseReport(testDb.prisma, caseId);

    expect(report.caseId).toBe(caseId);
    expect(report.version).toBe(1);
    expect(report.status).toBe("final");
    expect(report.generatedBy).toBe("system");
    expect(typeof report.reportHash).toBe("string");
    expect(report.reportHash!.length).toBeGreaterThan(0);
    expect(report.canonicalPayload).toHaveProperty("caseId");
    expect(report.canonicalPayload).toHaveProperty("subject");
    expect(report.canonicalPayload).toHaveProperty("riskRating");
    expect(report.canonicalPayload).toHaveProperty("findings");
    expect(report.canonicalPayload).toHaveProperty("candidates");
    expect(report.canonicalPayload).toHaveProperty("sourceCoverage");
    expect(report.canonicalPayload).toHaveProperty("generatedAt");
  });

  it("report hash is deterministic for same case state", async () => {
    const r1 = await generateCaseReport(testDb.prisma, caseId);
    const r2 = await generateCaseReport(testDb.prisma, caseId);
    expect(r1.reportHash).toBe(r2.reportHash);
  });

  it("version increments on each persist", async () => {
    const { createReport } = await import("@aml-dd/db");

    const r1 = await generateCaseReport(testDb.prisma, caseId);
    await createReport(testDb.prisma, r1);

    const r2 = await generateCaseReport(testDb.prisma, caseId);
    expect(r2.version).toBe(2);
  });

  it("persists report to DB and retrieves it via getLatestReport", async () => {
    const { createReport, getLatestReport } = await import("@aml-dd/db");

    const report = await generateCaseReport(testDb.prisma, caseId);
    const created = await createReport(testDb.prisma, report);
    expect(created.id).toBeDefined();

    const latest = await getLatestReport(testDb.prisma, caseId);
    expect(latest?.caseId).toBe(caseId);
    expect(latest?.version).toBe(1);
    expect(latest?.reportHash).toBe(report.reportHash);
  });
});
