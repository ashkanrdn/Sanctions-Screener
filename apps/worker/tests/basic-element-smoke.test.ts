import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import {
  getAgentRuntimeConfig,
  getReasoningModelId,
  shouldUseGoogle
} from "@aml-dd/agents";
import { createTestPrisma } from "@aml-dd/db";

import { startApiServer } from "../src/api-server";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("basic element limited full workflow smoke", () => {
  const cleanupTasks: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanupTasks.length > 0) {
      const cleanup = cleanupTasks.pop();
      if (cleanup) {
        await cleanup();
      }
    }
  });

  it("runs the backend workflow for Basic Element Limited and logs the outputs", async () => {
    const testDb = await createTestPrisma();
    cleanupTasks.push(testDb.cleanup);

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

    console.log("=== BASIC ELEMENT SMOKE: AGENT RUNTIME ===");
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

    const createResponse = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: "Basic Element Limited",
        entityType: "organization",
        jurisdiction: "JE",
        registrationNumber: "84039",
        mode: "enhanced_dd"
      })
    });

    expect(createResponse.status).toBe(201);

    const created = (await createResponse.json()) as {
      caseRecord: { id: string; status: string; policyVersion: string };
      primarySubject: { displayName: string; entityType: string };
    };

    console.log("=== BASIC ELEMENT SMOKE: CASE CREATED ===");
    console.log(JSON.stringify(created, null, 2));

    const startResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/start`, {
      method: "POST"
    });
    expect(startResponse.status).toBe(200);

    for (let index = 0; index < 7; index += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const detailResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}`);
    expect(detailResponse.status).toBe(200);

    const detail = (await detailResponse.json()) as {
      caseRecord: {
        id: string;
        status: string;
        currentPhase?: string;
        finalRiskRating?: string;
        policyVersion: string;
      };
      workflowHeader: { stageLabel: string; statusLabel: string; riskLabel: string };
      screeningProfile: {
        policyVersion: string;
        activeSources: Array<{ id: string; name: string }>;
      };
      matchCandidates: Array<{
        id: string;
        sourceListId: string;
        matchState: string;
        reasoningLevel: string;
        assessmentSummary: string;
        matchedFields: Record<string, unknown>;
        conflictingFields: Record<string, unknown>;
        missingFields: string[];
      }>;
      findings: Array<{
        id: string;
        category: string;
        status: string;
        title: string;
        summary: string;
      }>;
      leads: Array<{
        id: string;
        leadType: string;
        status: string;
        title: string;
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

    expect(detail.caseRecord.status).toBe("awaiting_analyst");
    expect(detail.caseRecord.currentPhase).toBe("analyst_review");
    expect(detail.caseRecord.finalRiskRating).toBe("critical");
    expect(
      detail.matchCandidates.some(
        (candidate) =>
          candidate.sourceListId === "ofac-sdn" && candidate.matchState === "confirmed_hit"
      )
    ).toBe(true);

    const eventsResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/events`);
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
    const deepInvestigationEvent = eventsPayload.events.find(
      (event) => event.eventType === "deep_investigation_skipped"
    );

    console.log("=== BASIC ELEMENT SMOKE: DETAIL ===");
    console.log(
      JSON.stringify(
        {
          caseRecord: detail.caseRecord,
          workflowHeader: detail.workflowHeader,
          screeningProfile: detail.screeningProfile,
          matchCandidates: detail.matchCandidates,
          findings: detail.findings,
          leads: detail.leads,
          sourceCoverage: detail.sourceCoverage,
          latestRiskDecision: detail.riskDecisions[0] ?? null
        },
        null,
        2
      )
    );

    console.log("=== BASIC ELEMENT SMOKE: EVENT TRACE ===");
    console.log(
      JSON.stringify(
        eventsPayload.events.map((event) => ({
          eventType: event.eventType,
          summary: event.summary
        })),
        null,
        2
      )
    );

    console.log("=== BASIC ELEMENT SMOKE: IDENTITY PREPARATION PAYLOAD ===");
    console.log(JSON.stringify(identityEvent?.payload ?? null, null, 2));

    const reportResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/reports`, {
      method: "POST"
    });
    expect(reportResponse.status).toBe(201);
    const reportBody = (await reportResponse.json()) as Record<string, unknown>;

    const latestReportResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/reports/latest`
    );
    expect(latestReportResponse.status).toBe(200);
    const latestReportBody = (await latestReportResponse.json()) as Record<string, unknown>;

    console.log("=== BASIC ELEMENT SMOKE: CANONICAL REPORT ===");
    console.log(JSON.stringify({ created: reportBody, latest: latestReportBody }, null, 2));

    const investigationReportResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/investigation-reports`,
      {
        method: "POST"
      }
    );
    expect(investigationReportResponse.status).toBe(202);
    const investigationReportBody = (await investigationReportResponse.json()) as {
      caseId: string;
      status: string;
    };

    console.log("=== BASIC ELEMENT SMOKE: INVESTIGATION REPORT ATTEMPT ===");
    console.log(
      JSON.stringify(
        {
          response: investigationReportBody,
          deepInvestigationEvent: deepInvestigationEvent ?? null
        },
        null,
        2
      )
    );

    const latestInvestigationReportResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/investigation-reports/latest`
    );
    expect(latestInvestigationReportResponse.status).toBe(404);

    expect(investigationReportBody.caseId).toBe(created.caseRecord.id);
    expect(investigationReportBody.status).toBe("no_report_generated");
    expect(deepInvestigationEvent?.summary).toContain("confirmed sanctions hit");
  });
});
