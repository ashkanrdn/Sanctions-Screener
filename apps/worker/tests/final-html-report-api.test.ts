import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createCase,
  createCaseSubject,
  createInvestigationReport,
  createTestPrisma
} from "@aml-dd/db";

describe("final html report api", () => {
  const cleanupTasks: Array<() => Promise<void>> = [];

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(async () => {
    while (cleanupTasks.length > 0) {
      const cleanup = cleanupTasks.pop();
      if (cleanup) {
        await cleanup();
      }
    }
  });

  it("returns a generated html final report with metadata", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const { startApiServer } = await import("../src/api-server");
    const server = startApiServer({
      db: testDb.prisma,
      host: "127.0.0.1",
      port: 0
    });

    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        })
    );

    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP server address.");
    }

    const baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;
    const caseId = randomUUID();
    const subjectId = randomUUID();
    const now = "2026-04-12T00:00:00.000Z";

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

    await createInvestigationReport(testDb.prisma, {
      id: randomUUID(),
      caseId,
      version: 1,
      status: "final",
      narrative: "Synthetic investigation narrative.",
      executiveSummary: "Synthetic investigation summary.",
      keyFindings: [],
      sources: [],
      coordinatorTrace: [],
      specialistOutputs: {},
      triggeredSignals: ["sanctions_ambiguity"],
      generatedAt: now,
      generatedBy: "system"
    });

    const response = await fetch(`${baseUrl}/cases/${caseId}/final-html-report`, {
      method: "POST"
    });

    const payload = (await response.json()) as {
      caseId: string;
      generatedAt: string;
      includedInvestigationReport: boolean;
      html: string;
      error?: string;
    };
    expect({ status: response.status, payload }).toMatchObject({
      status: 200,
      payload: {
        caseId,
        includedInvestigationReport: true
      }
    });
    expect(payload.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(payload.html).toContain("<!DOCTYPE html>");
  });

  it("rejects final html report generation before the case reaches final review", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

    const { startApiServer } = await import("../src/api-server");
    const server = startApiServer({
      db: testDb.prisma,
      host: "127.0.0.1",
      port: 0
    });

    cleanupTasks.push(
      () =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        })
    );

    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP server address.");
    }

    const baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;
    const caseId = randomUUID();
    const subjectId = randomUUID();
    const now = "2026-04-12T00:00:00.000Z";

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

    const response = await fetch(`${baseUrl}/cases/${caseId}/final-html-report`, {
      method: "POST"
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Final HTML reports are only available after analyst review is complete."
    });
  });
});
