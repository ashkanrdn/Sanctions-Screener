import {
  getLatestInvestigationReport,
  type prisma
} from "@aml-dd/db";
import {
  generateFinalHtmlReport,
  type FinalHtmlReportInput
} from "@aml-dd/agents";

type WorkerDb = typeof prisma;

export type FinalHtmlReportArtifact = {
  caseId: string;
  generatedAt: string;
  includedInvestigationReport: boolean;
  html: string;
};

export async function buildFinalHtmlReportInput(
  db: WorkerDb,
  caseId: string
): Promise<FinalHtmlReportInput> {
  const [
    caseRecord,
    subjects,
    findings,
    matchCandidates,
    sourceCoverage,
    riskDecisions,
    leads,
    ownershipEdges,
    events,
    investigationReport
  ] = await Promise.all([
    db.case.findUniqueOrThrow({ where: { id: caseId } }),
    db.caseSubject.findMany({ where: { caseId } }),
    db.finding.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } }),
    db.matchCandidate.findMany({ where: { caseId }, orderBy: { assessedAt: "asc" } }),
    db.sourceCoverage.findMany({ where: { caseId }, orderBy: { searchedAt: "asc" } }),
    db.riskDecision.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } }),
    db.lead.findMany({ where: { caseId }, orderBy: { discoveredAt: "asc" } }),
    db.ownershipEdge.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } }),
    db.caseEvent.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } }),
    getLatestInvestigationReport(db as never, caseId)
  ]);

  const primarySubject = subjects.find((subject) => subject.role === "primary_subject");
  if (!primarySubject) {
    throw new Error(`Primary subject not found for case ${caseId}`);
  }

  const finalDecision = riskDecisions.at(-1);

  return {
    case: {
      caseId: caseRecord.id,
      mode: caseRecord.mode,
      status: caseRecord.status,
      policyVersion: caseRecord.policyVersion,
      finalRiskRating: caseRecord.finalRiskRating,
      createdAt: caseRecord.createdAt.toISOString(),
      finalizedAt: caseRecord.finalizedAt?.toISOString() ?? null
    },
    primarySubject: {
      id: primarySubject.id,
      displayName: primarySubject.displayName,
      legalName: primarySubject.legalName,
      entityType: primarySubject.entityType,
      jurisdiction: primarySubject.jurisdiction,
      registrationNumber: primarySubject.registrationNumber,
      aliases: Array.isArray(primarySubject.aliases)
        ? primarySubject.aliases.map((value) => String(value))
        : []
    },
    findings: findings.map((finding) => ({
      id: finding.id,
      category: finding.category,
      status: finding.status,
      evidenceTier: finding.evidenceTier,
      title: finding.title,
      summary: finding.summary,
      dispositionNote: finding.dispositionNote
    })),
    matchCandidates: matchCandidates.map((candidate) => ({
      id: candidate.id,
      sourceListId: candidate.sourceListId,
      matchState: candidate.matchState,
      reasoningLevel: candidate.reasoningLevel,
      assessmentSummary: candidate.assessmentSummary,
      score:
        candidate.scores &&
        typeof candidate.scores === "object" &&
        "overall" in candidate.scores &&
        typeof candidate.scores.overall === "number"
          ? candidate.scores.overall
          : null
    })),
    sourceCoverage: sourceCoverage.map((coverage) => ({
      id: coverage.id,
      sourceDefinitionId: coverage.sourceDefinitionId,
      coverageState: coverage.coverageState,
      querySummary: coverage.querySummary,
      searchedAt: coverage.searchedAt?.toISOString() ?? null
    })),
    riskDecisions: riskDecisions.map((decision) => ({
      id: decision.id,
      decisionType: decision.decisionType,
      rating: decision.rating,
      rationale: decision.rationale,
      createdAt: decision.createdAt.toISOString(),
      createdBy: decision.createdBy
    })),
    leadSummary: leads.map((lead) => ({
      id: lead.id,
      leadType: lead.leadType,
      title: lead.title,
      summary: lead.summary,
      status: lead.status,
      url: lead.url
    })),
    ownershipAndControl: ownershipEdges.map((edge) => ({
      id: edge.id,
      fromSubjectId: edge.fromSubjectId,
      toSubjectId: edge.toSubjectId,
      relationshipType: edge.relationshipType,
      verificationState: edge.verificationState,
      percentage: edge.percentage === null ? null : Number(edge.percentage)
    })),
    analystDispositionSummary: {
      totalFindings: findings.length,
      findingsWithDisposition: findings.filter((finding) => finding.dispositionNote !== null).length,
      finalDecisionRationale: finalDecision?.rationale ?? null
    },
    investigationReport: investigationReport
      ? {
          executiveSummary: investigationReport.executiveSummary,
          narrative: investigationReport.narrative,
          keyFindings: investigationReport.keyFindings.map((finding) => ({
            category: finding.category,
            title: finding.title,
            summary: finding.summary,
            severity: finding.severity,
            sources: finding.sources
          })),
          keySources: investigationReport.sources.map((source) => ({
            title: source.title,
            url: source.url,
            domain: source.domain,
            relevance: source.relevance
          })),
          triggeredSignals: investigationReport.triggeredSignals,
          traceSummary: compactTraceSummary(investigationReport.coordinatorTrace)
        }
      : null,
    eventTraceSummary: events.map((event) => ({
      eventType: event.eventType,
      summary: event.summary,
      createdAt: event.createdAt.toISOString()
    }))
  };
}

export async function createFinalHtmlReport(
  db: WorkerDb,
  caseId: string,
  options: {
    renderHtml?: (report: FinalHtmlReportInput) => Promise<string>;
    env?: NodeJS.ProcessEnv;
  } = {}
): Promise<FinalHtmlReportArtifact> {
  const report = await buildFinalHtmlReportInput(db, caseId);
  assertFinalHtmlReportReady(report.case.status);

  const generatedAt = new Date().toISOString();
  const downloadPath = `/cases/${caseId}/final-report?download=1`;
  const html = options.renderHtml
    ? await options.renderHtml(report)
    : await generateFinalHtmlReport({
        report,
        downloadPath,
        env: options.env
      });

  return {
    caseId,
    generatedAt,
    includedInvestigationReport: report.investigationReport !== null,
    html
  };
}

export function isFinalHtmlReportReady(status: string) {
  return status === "ready_for_final_review" || status === "finalized";
}

export function assertFinalHtmlReportReady(status: string) {
  if (!isFinalHtmlReportReady(status)) {
    throw new Error("Final HTML reports are only available after analyst review is complete.");
  }
}

function compactTraceSummary(trace: unknown[]) {
  return trace.flatMap((entry) => {
    if (!entry || typeof entry !== "object") {
      return [];
    }

    const step =
      "agentStep" in entry && typeof entry.agentStep === "string" ? entry.agentStep : "trace";
    const summary = "summary" in entry && typeof entry.summary === "string" ? entry.summary : null;
    return summary ? [`${step}: ${summary}`] : [];
  });
}
