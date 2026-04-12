import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestPrisma } from "@aml-dd/db";
import { getPolicyConfig, resolveScreeningScope } from "@aml-dd/policy";

import { startApiServer } from "../src/api-server";
import { runCaseWorkflowTick } from "../src/jobs/case-runner";

type OutcomeBucket = "hit" | "grey_area" | "no_sanctions";
type ExpectedSignal = "confirmed_hit" | "review_candidate" | "high_risk_context" | "clean";

type Scenario = {
  name: string;
  entityType: "person" | "organization";
  jurisdiction: string;
  dateOfBirth?: string;
  policyMode: "default" | "expanded";
  expectedBucket: OutcomeBucket;
  expectedSignal: ExpectedSignal;
};

type CaseDetail = {
  caseRecord: {
    id: string;
    status: string;
    currentPhase?: string;
    finalRiskRating?: string;
  };
  workflowHeader: {
    stageLabel: string;
    statusLabel: string;
    riskLabel: string;
  };
  matchCandidates: Array<{
    sourceListId: string;
    matchState: string;
    reasoningLevel: string;
    queryVariant: string;
    assessmentSummary: string;
  }>;
  findings: Array<{
    category: string;
    title: string;
    status: string;
  }>;
  leads: Array<{
    leadType: string;
    status: string;
    title: string;
  }>;
};

type CaseEventsPayload = {
  events: Array<{
    eventType: string;
    summary: string;
  }>;
};

type CaseRunResult = {
  scenario: Scenario;
  detail: CaseDetail;
  events: CaseEventsPayload["events"];
  outcome: OutcomeBucket;
};

const MATRIX_POLICY_ID = "policy-v2-sanctions-name-matrix-e2e";
const MATRIX_POLICY_VERSION = "policy.v2.sanctions-name-matrix-e2e";
const WORKFLOW_TICK_COUNT = 7;

const hitScenarios: Scenario[] = [
  {
    name: "Guennadi Timtchenko",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1952-11-09",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  },
  {
    name: "Igor Sechin",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1960-09-07",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  },
  {
    name: "Roman Abramovic",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1966-10-24",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  },
  {
    name: "Oleg Deripaska",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1968-01-02",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  },
  {
    name: "Arkadij Rotenberg",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1951-12-15",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  },
  {
    name: "Alisher Usmanov",
    entityType: "person",
    jurisdiction: "RU",
    dateOfBirth: "1953-09-09",
    policyMode: "expanded",
    expectedBucket: "hit",
    expectedSignal: "confirmed_hit"
  }
];

const greyAreaScenarios: Scenario[] = [
  {
    name: "Transoil LLC",
    entityType: "organization",
    jurisdiction: "RU",
    policyMode: "expanded",
    expectedBucket: "grey_area",
    expectedSignal: "review_candidate"
  },
  {
    name: "Stroytransgaz JSC",
    entityType: "organization",
    jurisdiction: "RU",
    policyMode: "expanded",
    expectedBucket: "grey_area",
    expectedSignal: "review_candidate"
  },
  {
    name: "Millhouse LLC",
    entityType: "organization",
    jurisdiction: "RU",
    policyMode: "expanded",
    expectedBucket: "grey_area",
    expectedSignal: "high_risk_context"
  },
  {
    name: "Basic Element Limited",
    entityType: "organization",
    jurisdiction: "JE",
    policyMode: "expanded",
    expectedBucket: "grey_area",
    expectedSignal: "review_candidate"
  },
  {
    name: "USM Holdings Limited",
    entityType: "organization",
    jurisdiction: "RU",
    policyMode: "expanded",
    expectedBucket: "grey_area",
    expectedSignal: "review_candidate"
  }
];

const noSanctionsScenarios: Scenario[] = [
  {
    name: "Grupo Bimbo S.A.B. de C.V.",
    entityType: "organization",
    jurisdiction: "MX",
    policyMode: "default",
    expectedBucket: "no_sanctions",
    expectedSignal: "clean"
  },
  {
    name: "Safaricom PLC",
    entityType: "organization",
    jurisdiction: "KE",
    policyMode: "default",
    expectedBucket: "no_sanctions",
    expectedSignal: "clean"
  },
  {
    name: "Grab Holdings Limited",
    entityType: "organization",
    jurisdiction: "SG",
    policyMode: "default",
    expectedBucket: "no_sanctions",
    expectedSignal: "clean"
  },
  {
    name: "Orascom Construction PLC",
    entityType: "organization",
    jurisdiction: "AE",
    policyMode: "default",
    expectedBucket: "no_sanctions",
    expectedSignal: "clean"
  },
  {
    name: "Shoprite Holdings Ltd",
    entityType: "organization",
    jurisdiction: "ZA",
    policyMode: "default",
    expectedBucket: "no_sanctions",
    expectedSignal: "clean"
  }
];

describe("sanctions name matrix e2e", () => {
  let testDb: Awaited<ReturnType<typeof createTestPrisma>>;
  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  const originalAgentMode = process.env.AML_DD_AGENT_MODE;

  beforeAll(async () => {
    process.env.AML_DD_AGENT_MODE = "heuristic";

    testDb = await createTestPrisma();
    await ensureMatrixPolicy(testDb.prisma);

    const server = startApiServer({
      db: testDb.prisma,
      host: "127.0.0.1",
      port: 0
    });

    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

    await once(server, "listening");

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP server address.");
    }

    baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;
  }, 120_000);

  afterAll(async () => {
    if (originalAgentMode === undefined) {
      delete process.env.AML_DD_AGENT_MODE;
    } else {
      process.env.AML_DD_AGENT_MODE = originalAgentMode;
    }

    if (closeServer) {
      await closeServer();
    }

    await testDb.cleanup();
  });

  it("classifies sanctioned people as hits", async () => {
    const results: CaseRunResult[] = [];

    for (const scenario of hitScenarios) {
      const result = await runScenario(scenario);
      expect(result.outcome).toBe(scenario.expectedBucket);
      expect(
        result.detail.matchCandidates.some((candidate) => candidate.matchState === "confirmed_hit")
      ).toBe(true);
      results.push(result);
    }

    logBucketSummary("HIT", results);
  }, 300_000);

  it("classifies sanctioned or opaque organizations as grey area", async () => {
    const results: CaseRunResult[] = [];

    for (const scenario of greyAreaScenarios) {
      const result = await runScenario(scenario);
      expect(result.outcome).toBe(scenario.expectedBucket);

      if (scenario.expectedSignal === "review_candidate") {
        expect(
          result.detail.matchCandidates.some((candidate) =>
            ["possible_hit", "inconclusive"].includes(candidate.matchState)
          )
        ).toBe(true);
      } else {
        expect(result.detail.matchCandidates).toHaveLength(0);
        expect(result.detail.caseRecord.finalRiskRating).toBe("high");
      }

      results.push(result);
    }

    logBucketSummary("GREY AREA", results);
  }, 300_000);

  it("classifies clean organizations as no sanctions", async () => {
    const results: CaseRunResult[] = [];

    for (const scenario of noSanctionsScenarios) {
      const result = await runScenario(scenario);
      expect(result.outcome).toBe(scenario.expectedBucket);
      expect(result.detail.matchCandidates).toHaveLength(0);
      expect(result.detail.caseRecord.finalRiskRating).toBe("low");
      results.push(result);
    }

    logBucketSummary("NO SANCTIONS", results);
  }, 300_000);

  async function runScenario(scenario: Scenario): Promise<CaseRunResult> {
    const createResponse = await fetch(`${baseUrl}/cases`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: scenario.name,
        entityType: scenario.entityType,
        jurisdiction: scenario.jurisdiction,
        dateOfBirth: scenario.dateOfBirth,
        mode: "enhanced_dd"
      })
    });

    expect(createResponse.status).toBe(201);

    const created = (await createResponse.json()) as {
      caseRecord: {
        id: string;
      };
    };

    if (scenario.policyMode === "expanded") {
      await testDb.prisma.case.update({
        where: { id: created.caseRecord.id },
        data: {
          policyVersion: MATRIX_POLICY_VERSION
        }
      });
    }

    const startResponse = await fetch(`${baseUrl}/cases/${created.caseRecord.id}/start`, {
      method: "POST"
    });
    expect(startResponse.status).toBe(200);

    for (let tick = 0; tick < WORKFLOW_TICK_COUNT; tick += 1) {
      await runCaseWorkflowTick(testDb.prisma);
    }

    const [detailResponse, eventsResponse] = await Promise.all([
      fetch(`${baseUrl}/cases/${created.caseRecord.id}`),
      fetch(`${baseUrl}/cases/${created.caseRecord.id}/events`)
    ]);

    expect(detailResponse.status).toBe(200);
    expect(eventsResponse.status).toBe(200);

    const detail = (await detailResponse.json()) as CaseDetail;
    const eventsPayload = (await eventsResponse.json()) as CaseEventsPayload;

    expect(detail.caseRecord.status).toBe("awaiting_analyst");
    expect(detail.caseRecord.currentPhase).toBe("analyst_review");

    const outcome = classifyOutcome(detail);

    logRunTrace({
      scenario,
      detail,
      events: eventsPayload.events,
      outcome
    });

    return {
      scenario,
      detail,
      events: eventsPayload.events,
      outcome
    };
  }
});

async function ensureMatrixPolicy(
  prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"]
) {
  const basePolicy = getPolicyConfig("policy.v2");
  const activeSourceIds = [...new Set([...basePolicy.activeSourceIds, "opensanctions-sanctions"])];
  const config = resolveScreeningScope({
    ...basePolicy,
    scopeLabel: `${basePolicy.scopeLabel} + OpenSanctions Combined Sanctions (matrix e2e)`,
    activeSourceIds,
    dormantSourceIds: basePolicy.dormantSourceIds.filter(
      (sourceId) => sourceId !== "opensanctions-sanctions"
    ),
    sourceRiskBands: {
      ...(basePolicy.sourceRiskBands ?? {}),
      "opensanctions-sanctions": "high"
    }
  });

  await prisma.policy.upsert({
    where: { id: MATRIX_POLICY_ID },
    update: {
      version: MATRIX_POLICY_VERSION,
      name: "Sanctions name matrix e2e policy",
      config
    },
    create: {
      id: MATRIX_POLICY_ID,
      version: MATRIX_POLICY_VERSION,
      name: "Sanctions name matrix e2e policy",
      config
    }
  });
}

function classifyOutcome(detail: CaseDetail): OutcomeBucket {
  if (detail.matchCandidates.some((candidate) => candidate.matchState === "confirmed_hit")) {
    return "hit";
  }

  if (
    detail.matchCandidates.some((candidate) =>
      ["possible_hit", "inconclusive"].includes(candidate.matchState)
    ) ||
    detail.caseRecord.finalRiskRating === "high" ||
    detail.caseRecord.finalRiskRating === "critical"
  ) {
    return "grey_area";
  }

  return "no_sanctions";
}

function logRunTrace(result: CaseRunResult) {
  const topMatch = [...result.detail.matchCandidates].sort(
    (left, right) => scoreMatchState(right.matchState) - scoreMatchState(left.matchState)
  )[0];

  console.log(`=== SANCTIONS NAME MATRIX: ${result.scenario.name} ===`);
  console.log(
    JSON.stringify(
      {
        requested: {
          policyMode: result.scenario.policyMode,
          bucket: result.scenario.expectedBucket,
          signal: result.scenario.expectedSignal
        },
        observed: {
          bucket: result.outcome,
          caseStatus: result.detail.caseRecord.status,
          currentPhase: result.detail.caseRecord.currentPhase,
          finalRiskRating: result.detail.caseRecord.finalRiskRating,
          workflowHeader: result.detail.workflowHeader
        },
        topMatch: topMatch
          ? {
              sourceListId: topMatch.sourceListId,
              matchState: topMatch.matchState,
              reasoningLevel: topMatch.reasoningLevel,
              queryVariant: topMatch.queryVariant,
              assessmentSummary: topMatch.assessmentSummary
            }
          : null,
        matchStates: result.detail.matchCandidates.map((candidate) => ({
          sourceListId: candidate.sourceListId,
          matchState: candidate.matchState,
          queryVariant: candidate.queryVariant
        })),
        findings: result.detail.findings.map((finding) => ({
          category: finding.category,
          status: finding.status,
          title: finding.title
        })),
        leads: result.detail.leads.map((lead) => ({
          leadType: lead.leadType,
          status: lead.status,
          title: lead.title
        })),
        eventTrace: result.events.map((event) => ({
          eventType: event.eventType,
          summary: event.summary
        }))
      },
      null,
      2
    )
  );
}

function logBucketSummary(label: string, results: CaseRunResult[]) {
  console.log(`=== SANCTIONS NAME MATRIX SUMMARY: ${label} ===`);
  console.log(
    JSON.stringify(
      results.map((result) => ({
        name: result.scenario.name,
        expectedBucket: result.scenario.expectedBucket,
        observedBucket: result.outcome,
        finalRiskRating: result.detail.caseRecord.finalRiskRating,
        topMatchState:
          [...result.detail.matchCandidates]
            .sort((left, right) => scoreMatchState(right.matchState) - scoreMatchState(left.matchState))
            .at(0)?.matchState ?? "none"
      })),
      null,
      2
    )
  );
}

function scoreMatchState(matchState: string) {
  switch (matchState) {
    case "confirmed_hit":
      return 4;
    case "possible_hit":
      return 3;
    case "inconclusive":
      return 2;
    default:
      return 1;
  }
}
