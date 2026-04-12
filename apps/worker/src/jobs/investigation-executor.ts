import { randomUUID } from "node:crypto";

import {
  buildAgentStepTrace,
  getAgentRuntimeConfig,
  shouldUseGoogle,
  runInvestigationCoordinator,
  type CoordinatorSubjectContext,
  type CoordinatorPriorPhaseContext
} from "@aml-dd/agents";
import type { CaseSubject } from "@aml-dd/contracts";
import {
  appendCaseEvent,
  createInvestigationReport,
  getNextInvestigationReportVersion,
  type prisma
} from "@aml-dd/db";
import { evaluateRiskSignals } from "./risk-signal-evaluator";

type WorkerDb = typeof prisma;

type SearchResult = {
  title: string;
  url: string;
  content?: string;
  score?: number;
};

export async function executeDeepInvestigation(
  db: WorkerDb,
  caseId: string,
  subject: CaseSubject
) {
  const now = new Date().toISOString();

  // 1. Evaluate risk signals
  const signalResult = await evaluateRiskSignals(db, caseId);

  if (!signalResult.shouldRunDeepInvestigation) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "deep_investigation_skipped",
      summary: `Deep investigation skipped: ${signalResult.reason === "confirmed_hit" ? "confirmed sanctions hit — no further investigation needed" : "no risk signals detected"}.`,
      payload: {
        reason: signalResult.reason,
        triggeredSignals: signalResult.triggeredSignals,
        ...buildAgentStepTrace({
          step: "deep_investigation",
          lane: "reasoning",
          summary: "Deep investigation gate evaluated risk signals and skipped execution.",
          counts: {
            triggeredSignalCount: signalResult.triggeredSignals.length
          }
        })
      },
      createdAt: now
    });
    return;
  }

  const agentConfig = getAgentRuntimeConfig();
  if (!shouldUseGoogle(agentConfig)) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "deep_investigation_unavailable",
      summary:
        "Deep investigation is unavailable because no Gemini API key is configured in the worker environment.",
      payload: {
        reason: "missing_google_api_key",
        ...buildAgentStepTrace({
          step: "deep_investigation",
          lane: "reasoning",
          summary: "Skipped deep investigation because Gemini credentials are unavailable.",
          counts: {
            triggeredSignalCount: signalResult.triggeredSignals.length,
            googleEnabled: false
          }
        })
      },
      createdAt: now
    });
    return;
  }

  // 2. Fetch prior phase data
  const [candidates, leads, riskDecisions, ownershipEdges, osintEvent] = await Promise.all([
    db.matchCandidate.findMany({
      where: { caseId, matchState: { in: ["possible_hit", "inconclusive"] } },
      select: {
        id: true,
        sourceListId: true,
        sourceEntityId: true,
        queryVariant: true,
        matchState: true,
        scores: true,
        matchedFields: true,
        conflictingFields: true,
        missingFields: true,
        assessmentSummary: true
      }
    }),
    db.lead.findMany({
      where: { caseId },
      select: { leadType: true, title: true, url: true, status: true }
    }),
    db.riskDecision.findMany({
      where: { caseId },
      select: { rating: true, rationale: true },
      orderBy: { createdAt: "desc" },
      take: 1
    }),
    db.ownershipEdge.findMany({
      where: { caseId },
      select: { id: true }
    }),
    db.caseEvent.findFirst({
      where: { caseId, eventType: "osint_leads_generated" },
      orderBy: { createdAt: "desc" }
    })
  ]);

  // 3. Extract search results from OSINT event payload (best effort)
  const searchResults: SearchResult[] = extractSearchResultsFromEvent(osintEvent?.payload);

  // 4. Build coordinator inputs
  const coordinatorSubject: CoordinatorSubjectContext = {
    name: subject.displayName,
    legalName: subject.legalName ?? undefined,
    entityType: subject.entityType === "person" ? "person" : "organization",
    jurisdiction: subject.jurisdiction ?? undefined,
    registrationNumber: subject.registrationNumber ?? undefined,
    dateOfBirth: subject.dateOfBirth ?? undefined
  };

  const coordinatorPriorPhase: CoordinatorPriorPhaseContext = {
    sanctionsCandidates: candidates.map((c) => ({
      candidateId: c.id,
      matchState: c.matchState as "possible_hit" | "inconclusive",
      sourceListId: c.sourceListId,
      sourceEntityId: c.sourceEntityId,
      queryVariant: c.queryVariant,
      scores: (c.scores as Record<string, number>) ?? {},
      matchedFields: Array.isArray(c.matchedFields) ? (c.matchedFields as string[]) : [],
      conflictingFields: Array.isArray(c.conflictingFields)
        ? (c.conflictingFields as string[])
        : [],
      missingFields: Array.isArray(c.missingFields) ? (c.missingFields as string[]) : [],
      assessmentSummary: c.assessmentSummary
    })),
    osintLeads: leads.map((l) => ({
      leadType: l.leadType,
      title: l.title,
      url: l.url ?? undefined
    })),
    ownershipEdgeCount: ownershipEdges.length,
    policyRating: riskDecisions[0]?.rating ?? undefined,
    searchResults
  };

  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId,
    actorType: "agent",
    eventType: "deep_investigation_started",
    summary: `Deep investigation started for ${subject.displayName}. Triggered by: ${signalResult.triggeredSignals.join(", ")}.`,
    payload: {
      triggeredSignals: signalResult.triggeredSignals,
      sanctionsCandidateCount: candidates.length,
      osintLeadCount: leads.length,
      ...buildAgentStepTrace({
        step: "deep_investigation",
        lane: "reasoning",
        summary: "Investigation coordinator started with prior-phase context.",
        counts: {
          triggeredSignalCount: signalResult.triggeredSignals.length,
          sanctionsCandidateCount: candidates.length,
          osintLeadCount: leads.length
        }
      })
    },
    createdAt: now
  });

  // 5. Run coordinator
  let coordinatorOutput;
  try {
    coordinatorOutput = await runInvestigationCoordinator(
      coordinatorSubject,
      coordinatorPriorPhase,
      signalResult.triggeredSignals
    );
  } catch (error) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "deep_investigation_failed",
      summary:
        error instanceof Error ? error.message : "Investigation coordinator failed unexpectedly.",
      payload: {
        error: error instanceof Error ? error.message : "Unknown error",
        triggeredSignals: signalResult.triggeredSignals,
        ...buildAgentStepTrace({
          step: "deep_investigation",
          lane: "reasoning",
          summary: "Investigation coordinator failed.",
          counts: {
            triggeredSignalCount: signalResult.triggeredSignals.length
          }
        })
      },
      createdAt: new Date().toISOString()
    });
    return;
  }

  // 6. Persist InvestigationReport
  const nextReportVersion = await getNextInvestigationReportVersion(db as never, caseId);
  const finishedAt = new Date().toISOString();

  await createInvestigationReport(db as never, {
    id: randomUUID(),
    caseId,
    version: nextReportVersion,
    status: "final",
    narrative: coordinatorOutput.narrative.fullNarrative,
    executiveSummary: coordinatorOutput.narrative.executiveSummary,
    keyFindings: coordinatorOutput.narrative.keyFindings,
    sources: coordinatorOutput.narrative.sources,
    coordinatorTrace: coordinatorOutput.coordinatorTrace,
    specialistOutputs: coordinatorOutput.specialistOutputs,
    triggeredSignals: signalResult.triggeredSignals,
    generatedAt: finishedAt,
    generatedBy: "agent"
  });

  // 7. Append completion event
  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId,
    actorType: "agent",
    eventType: "deep_investigation_completed",
    summary: `Deep investigation completed for ${subject.displayName}. ${coordinatorOutput.narrative.keyFindings.length} key findings identified.`,
    payload: {
      triggeredSignals: signalResult.triggeredSignals,
      keyFindingCount: coordinatorOutput.narrative.keyFindings.length,
      sourceCount: coordinatorOutput.narrative.sources.length,
      specialistsRun: Object.keys(coordinatorOutput.specialistOutputs),
      ...buildAgentStepTrace({
        step: "deep_investigation",
        lane: "reasoning",
        summary: "Investigation coordinator completed and persisted an investigation report.",
        counts: {
          triggeredSignalCount: signalResult.triggeredSignals.length,
          keyFindingCount: coordinatorOutput.narrative.keyFindings.length,
          sourceCount: coordinatorOutput.narrative.sources.length,
          specialistCount: Object.keys(coordinatorOutput.specialistOutputs).length
        }
      })
    },
    createdAt: finishedAt
  });
}

function extractSearchResultsFromEvent(payload: unknown): SearchResult[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const p = payload as Record<string, unknown>;
  if (!Array.isArray(p.searchResults)) return [];
  return (p.searchResults as unknown[]).filter(isSearchResult);
}

function isSearchResult(val: unknown): val is SearchResult {
  return (
    typeof val === "object" &&
    val !== null &&
    "title" in val &&
    "url" in val &&
    typeof (val as SearchResult).title === "string" &&
    typeof (val as SearchResult).url === "string"
  );
}
