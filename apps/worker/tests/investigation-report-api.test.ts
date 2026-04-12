import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createCase,
  createCaseSubject,
  createMatchCandidate,
  createTestPrisma
} from "@aml-dd/db";

vi.mock("@aml-dd/agents", async () => {
  const actual = await vi.importActual<typeof import("@aml-dd/agents")>("@aml-dd/agents");

  return {
    ...actual,
    runInvestigationCoordinator: vi.fn(async () => ({
      narrative: {
        executiveSummary: "Synthetic investigation summary.",
        fullNarrative: "Synthetic investigation narrative.",
        keyFindings: [
          {
            category: "sanctions",
            title: "Ambiguous sanctions exposure",
            summary: "Manual review required.",
            severity: "high",
            sources: ["https://example.com/source"]
          }
        ],
        sources: [
          {
            title: "Example source",
            url: "https://example.com/source",
            domain: "example.com",
            relevance: "supporting"
          }
        ]
      },
      specialistOutputs: {},
      coordinatorTrace: []
    }))
  };
});

describe("investigation report api", () => {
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

  it("creates and retrieves an investigation report for a grey-zone case", async () => {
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

    const createRes = await fetch(`${baseUrl}/cases/${caseId}/investigation-reports`, {
      method: "POST"
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      id: string;
      caseId: string;
      version: number;
      executiveSummary: string;
      narrative: string;
      triggeredSignals: string[];
    };
    expect(createdBody.id).toBeDefined();
    expect(createdBody.caseId).toBe(caseId);
    expect(createdBody.version).toBe(1);
    expect(createdBody.executiveSummary).toContain("Synthetic");
    expect(createdBody.narrative).toContain("Synthetic");
    expect(createdBody.triggeredSignals).toContain("sanctions_ambiguity");

    const latestRes = await fetch(`${baseUrl}/cases/${caseId}/investigation-reports/latest`);
    expect(latestRes.status).toBe(200);
    const latestBody = (await latestRes.json()) as { caseId: string; version: number };
    expect(latestBody.caseId).toBe(caseId);
    expect(latestBody.version).toBe(1);
  });
});
