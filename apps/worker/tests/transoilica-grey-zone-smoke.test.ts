import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import {
  getAgentRuntimeConfig,
  getReasoningModelId,
  shouldUseGoogle
} from "@aml-dd/agents";
import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

import { startApiServer } from "../src/api-server";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("transoilica llc grey-zone smoke", () => {
  const cleanupTasks: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanupTasks.length > 0) {
      const cleanup = cleanupTasks.pop();
      if (cleanup) {
        await cleanup();
      }
    }
  });

  it("runs a raw typo-style grey-zone workflow and persists agent-step trace", async () => {
    const originalAgentMode = process.env.AML_DD_AGENT_MODE;
    process.env.AML_DD_AGENT_MODE = "google";

    const testDb = await createTestPrisma();
    cleanupTasks.push(async () => {
      if (originalAgentMode === undefined) {
        delete process.env.AML_DD_AGENT_MODE;
      } else {
        process.env.AML_DD_AGENT_MODE = originalAgentMode;
      }
      await testDb.cleanup();
    });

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

    const agentConfig = getAgentRuntimeConfig();
    const googleEnabled = shouldUseGoogle(agentConfig);
    const reasoningModel = getReasoningModelId();

    console.log("=== TRANSOILICA SMOKE: AGENT RUNTIME ===");
    console.log(
      JSON.stringify(
        {
          mode: agentConfig.mode,
          defaultModel: agentConfig.modelId,
          reasoningModel,
          googleEnabled
        },
        null,
        2
      )
    );

    expect(agentConfig.modelId).toBe("gemini-3-flash-preview");
    expect(reasoningModel).toBe("gemini-3.1-pro-preview");
    expect(googleEnabled).toBe(true);

    const caseId = randomUUID();
    const subjectId = randomUUID();
    const now = "2026-04-12T00:00:00.000Z";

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
      displayName: "Transoilica llc",
      aliases: []
    });

    for (let index = 0; index < 7; index += 1) {
      console.log(`=== TRANSOILICA SMOKE: WORKFLOW TICK ${index + 1} ===`);
      await runCaseWorkflowTick(testDb.prisma);
    }

    const detailResponse = await fetch(`${baseUrl}/cases/${caseId}`);
    expect(detailResponse.status).toBe(200);
    const detail = (await detailResponse.json()) as {
      caseRecord: {
        id: string;
        status: string;
        currentPhase?: string;
        finalRiskRating?: string;
      };
      matchCandidates: Array<{
        sourceListId: string;
        matchState: string;
        queryVariant: string;
        assessmentSummary: string;
      }>;
      findings: Array<{
        category: string;
        title: string;
        summary: string;
      }>;
      sourceCoverage: Array<{
        sourceDefinitionId: string;
        coverageState: string;
      }>;
      riskDecisions: Array<{
        rating: string;
        ruleId: string;
        rationale: string;
      }>;
    };

    const eventsResponse = await fetch(`${baseUrl}/cases/${caseId}/events`);
    expect(eventsResponse.status).toBe(200);
    const eventsPayload = (await eventsResponse.json()) as {
      events: Array<{
        eventType: string;
        summary: string;
        payload?: Record<string, unknown>;
      }>;
    };

    const identityEvent = eventsPayload.events.find(
      (event) => event.eventType === "identity_variants_prepared"
    );
    const agentEvents = eventsPayload.events.filter(
      (event) =>
        event.payload &&
        typeof event.payload === "object" &&
        !Array.isArray(event.payload) &&
        "agentStep" in event.payload
    );

    console.log("=== TRANSOILICA SMOKE: DETAIL ===");
    console.log(JSON.stringify(detail, null, 2));

    console.log("=== TRANSOILICA SMOKE: AGENT EVENTS ===");
    console.log(
      JSON.stringify(
        agentEvents.map((event) => ({
          eventType: event.eventType,
          summary: event.summary,
          payload: event.payload
        })),
        null,
        2
      )
    );

    console.log("=== TRANSOILICA SMOKE: IDENTITY PAYLOAD ===");
    console.log(JSON.stringify(identityEvent?.payload ?? null, null, 2));

    const reportResponse = await fetch(`${baseUrl}/cases/${caseId}/reports`, {
      method: "POST"
    });
    expect(reportResponse.status).toBe(201);
    const reportBody = (await reportResponse.json()) as Record<string, unknown>;

    const latestInvestigationResponse = await fetch(
      `${baseUrl}/cases/${caseId}/investigation-reports/latest`
    );

    let latestInvestigationBody: Record<string, unknown> | null = null;
    if (latestInvestigationResponse.status === 200) {
      latestInvestigationBody = (await latestInvestigationResponse.json()) as Record<string, unknown>;
    }

    console.log("=== TRANSOILICA SMOKE: REPORTS ===");
    console.log(
      JSON.stringify(
        {
          canonicalReport: reportBody,
          investigationReportStatus: latestInvestigationResponse.status,
          investigationReport: latestInvestigationBody
        },
        null,
        2
      )
    );

    expect(detail.caseRecord.status).toBe("awaiting_analyst");
    expect(agentEvents.length).toBeGreaterThan(0);
    expect(
      agentEvents.some(
        (event) =>
          typeof event.payload?.["model"] === "string" &&
          event.payload["model"] === "gemini-3-flash-preview"
      )
    ).toBe(true);
    expect(
      agentEvents.some(
        (event) =>
          typeof event.payload?.["model"] === "string" &&
          event.payload["model"] === "gemini-3.1-pro-preview"
      )
    ).toBe(true);
    expect(identityEvent).toBeTruthy();

    const identityPayload = identityEvent?.payload as Record<string, unknown>;
    const searchPlan = identityPayload.searchPlan as Record<string, unknown> | undefined;
    const exactEntityQueries = Array.isArray(searchPlan?.exactEntityQueries)
      ? (searchPlan?.exactEntityQueries as string[])
      : [];
    const extraSearchVariants = Array.isArray(searchPlan?.extraSearchVariants)
      ? (searchPlan?.extraSearchVariants as string[])
      : [];

    expect(exactEntityQueries.some((query) => /Transoil LLC|OOO Transoil|Deripaska/i.test(query))).toBe(
      false
    );
    expect(extraSearchVariants.some((variant) => /Transoil LLC|OOO Transoil|Deripaska/i.test(variant))).toBe(
      false
    );

    expect(reportBody["caseId"]).toBe(caseId);
    expect(latestInvestigationResponse.status).toBe(200);
    expect(latestInvestigationBody?.["caseId"]).toBe(caseId);
    expect(
      eventsPayload.events.some((event) => event.eventType === "deep_investigation_completed")
    ).toBe(true);
  }, 300_000);
});
