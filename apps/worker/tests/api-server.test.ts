import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { createLead, createTestPrisma } from "@aml-dd/db";

import { startApiServer } from "../src/api-server";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";

describe("worker api server", () => {
  const cleanupTasks: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanupTasks.length > 0) {
      const cleanup = cleanupTasks.pop();
      if (cleanup) {
        await cleanup();
      }
    }
  });

  it("archives a case over HTTP and hides it from the case list", async () => {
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

    const createResponse = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: "Archive API Ltd",
        entityType: "organization",
        jurisdiction: "GB",
        mode: "quick_screen"
      })
    });

    expect(createResponse.status).toBe(201);

    const created = (await createResponse.json()) as {
      caseRecord: { id: string };
    };

    const listBeforeArchive = await fetch(`${baseUrl}/cases`);
    expect(listBeforeArchive.status).toBe(200);

    const beforePayload = (await listBeforeArchive.json()) as {
      cases: Array<{ id: string }>;
    };
    expect(beforePayload.cases.map((item) => item.id)).toContain(created.caseRecord.id);

    const archiveResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/archive`, {
      method: "POST"
    });
    expect(archiveResponse.status).toBe(200);

    const listAfterArchive = await fetch(`${baseUrl}/cases`);
    expect(listAfterArchive.status).toBe(200);

    const afterPayload = (await listAfterArchive.json()) as {
      cases: Array<{ id: string }>;
    };
    expect(afterPayload.cases.map((item) => item.id)).not.toContain(created.caseRecord.id);
  });

  it("executes the case lifecycle over HTTP and exposes review state", async () => {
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

    const createResponse = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: "Michael Kuajien",
        entityType: "person",
        jurisdiction: "KE",
        dateOfBirth: "1979-01-01",
        mode: "enhanced_dd"
      })
    });

    expect(createResponse.status).toBe(201);

    const created = (await createResponse.json()) as {
      caseRecord: { id: string; status: string };
      primarySubject: { displayName: string; entityType: string };
    };

    expect(created.caseRecord.status).toBe("draft");
    expect(created.primarySubject.displayName).toBe("Michael Kuajien");
    expect(created.primarySubject.entityType).toBe("person");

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
      caseRecord: { status: string; currentPhase?: string; finalRiskRating?: string };
      workflowHeader: { stageLabel: string; statusLabel: string; riskLabel: string };
      screeningProfile: { policyVersion: string };
      matchCandidates: Array<{ matchState: string; sourceListId: string }>;
      findings: Array<{ id: string; category: string; status: string }>;
      sourceCoverage: Array<{ coverageState: string; sourceDefinitionId: string }>;
      riskDecisions: Array<{ rating: string }>;
    };

    expect(detail.caseRecord.status).toBe("awaiting_analyst");
    expect(detail.caseRecord.currentPhase).toBe("analyst_review");
    expect(detail.workflowHeader.stageLabel).toBe("Analyst Review");
    expect(detail.workflowHeader.statusLabel).toBe("awaiting analyst");
    expect(detail.workflowHeader.riskLabel).toBe("critical");
    expect(detail.screeningProfile.policyVersion).toBe("policy.v2");
    expect(detail.matchCandidates.some((candidate) => candidate.matchState === "confirmed_hit")).toBe(
      true
    );
    expect(detail.findings.some((finding) => finding.category === "sanctions")).toBe(true);
    expect(
      detail.sourceCoverage.some(
        (coverage) =>
          coverage.sourceDefinitionId === "ofac-sdn" &&
          coverage.coverageState === "found_result"
      )
    ).toBe(true);
    expect(detail.riskDecisions[0]?.rating).toBe("critical");

    const sanctionsFinding = detail.findings.find(
      (finding) => finding.category === "sanctions"
    );
    expect(sanctionsFinding?.id).toBeTruthy();

    const dispositionResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/findings/${sanctionsFinding?.id}/disposition`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action: "confirm",
          reasonCode: "matched-identifiers",
          note: "Analyst confirmed the sanctions evidence."
        })
      }
    );

    expect(dispositionResponse.status).toBe(200);

    const analystReviewResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/analyst-review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          rating: "critical",
          reasonCode: "manual-review-complete",
          rationale: "Analyst agrees with the confirmed sanctions outcome."
        })
      }
    );

    expect(analystReviewResponse.status).toBe(200);

    const reviewedDetailResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}`);
    expect(reviewedDetailResponse.status).toBe(200);
    const reviewedDetail = (await reviewedDetailResponse.json()) as {
      caseRecord: { status: string; finalRiskRating?: string };
      findings: Array<{ status: string }>;
      riskDecisions: Array<{ decisionType: string; createdBy: string }>;
    };

    expect(reviewedDetail.caseRecord.status).toBe("ready_for_final_review");
    expect(reviewedDetail.caseRecord.finalRiskRating).toBe("critical");
    expect(reviewedDetail.findings.some((finding) => finding.status === "analyst_confirmed")).toBe(
      true
    );
    expect(
      reviewedDetail.riskDecisions.some(
        (decision) =>
          decision.decisionType === "final_analyst_rating" &&
          decision.createdBy === "analyst"
      )
    ).toBe(true);

    const eventsResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/events`);
    expect(eventsResponse.status).toBe(200);

    const eventsPayload = (await eventsResponse.json()) as {
      events: Array<{ eventType: string }>;
    };

    expect(eventsPayload.events.map((event) => event.eventType)).toEqual(
      expect.arrayContaining([
        "case_created",
        "case_started",
        "phase_started",
        "identity_variants_prepared",
        "core_sanctions_screened",
        "risk_evaluated",
        "finding_disposition_recorded",
        "analyst_review_completed",
        "awaiting_analyst"
      ])
    );

    const [sourceSnapshots, sourceCoverage] = await Promise.all([
      testDb.prisma.sourceSnapshot.findMany({
        orderBy: { sourceDefinitionId: "asc" }
      }),
      testDb.prisma.sourceCoverage.findMany({
        where: { caseId: created.caseRecord.id },
        orderBy: { sourceDefinitionId: "asc" }
      })
    ]);

    expect(sourceSnapshots.map((snapshot) => snapshot.versionLabel)).toEqual([
      "20260411023739-bgn",
      "20260411021028-ndr",
      "20260411005702-lzm"
    ]);
    expect(sourceCoverage.map((coverage) => coverage.coverageState)).toEqual([
      "searched_no_result",
      "found_result",
      "searched_no_result"
    ]);

    const reviewSummaryResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/review-summary`
    );
    expect(reviewSummaryResponse.status).toBe(200);

    const reviewSummary = (await reviewSummaryResponse.json()) as {
      groupedResults: Array<{ title: string; count: number }>;
    };

    expect(reviewSummary.groupedResults.map((group) => group.title)).toEqual([
      "Match candidates",
      "Findings",
      "Leads",
      "Source coverage"
    ]);
    expect(reviewSummary.groupedResults[0]?.count).toBeGreaterThan(0);

    const manualLead = await createLead(testDb.prisma, {
      id: "lead-api-1",
      caseId: created.caseRecord.id,
      subjectId: created.primarySubject.displayName ? undefined : undefined,
      leadType: "adverse_media",
      title: "Adverse lead",
      summary: "Needs conversion",
      url: "https://news.example.com/lead",
      sourceDomain: "news.example.com",
      discoveredBy: "agent",
      discoveredAt: "2026-04-11T00:00:00.000Z",
      status: "new",
      artifactRefs: [],
      sourceRefs: []
    });

    const verifyLeadResponse = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/leads/${manualLead.id}/action`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action: "verify",
          verificationOutcome: "confirmed_source",
          note: "Verified through API."
        })
      }
    );

    expect(verifyLeadResponse.status).toBe(200);

    const reportRes = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/reports`,
      { method: "POST" }
    );
    expect(reportRes.status).toBe(201);
    const reportBody = (await reportRes.json()) as {
      id: string;
      caseId: string;
      version: number;
      status: string;
      reportHash: string;
    };
    expect(reportBody.id).toBeDefined();
    expect(reportBody.caseId).toBe(created.caseRecord.id);
    expect(reportBody.version).toBe(1);
    expect(reportBody.status).toBe("final");
    expect(reportBody.reportHash).toBeTruthy();

    const latestRes = await fetch(
      `${baseUrl}/cases/${created.caseRecord.id}/reports/latest`
    );
    expect(latestRes.status).toBe(200);
    const latestBody = (await latestRes.json()) as { caseId: string; version: number };
    expect(latestBody.caseId).toBe(created.caseRecord.id);
    expect(latestBody.version).toBe(1);
  });
});
