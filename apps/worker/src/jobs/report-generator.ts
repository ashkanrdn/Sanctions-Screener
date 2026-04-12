import { createHash, randomUUID } from "node:crypto";

import type { Report } from "@aml-dd/contracts";
import type { prisma } from "@aml-dd/db";

type WorkerDb = typeof prisma;

export async function generateCaseReport(db: WorkerDb, caseId: string): Promise<Report> {
  const [caseRecord, subjects, findings, candidates, sourceCoverage, riskDecisions, events] =
    await Promise.all([
      db.case.findUniqueOrThrow({ where: { id: caseId } }),
      db.caseSubject.findMany({ where: { caseId } }),
      db.finding.findMany({ where: { caseId } }),
      db.matchCandidate.findMany({ where: { caseId } }),
      db.sourceCoverage.findMany({ where: { caseId } }),
      db.riskDecision.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } }),
      db.caseEvent.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } })
    ]);

  const primarySubject = subjects.find((s) => s.role === "primary_subject");

  const generatedAt = new Date().toISOString();

  // State snapshot excludes generatedAt so the hash is deterministic for the same case state
  const stateSnapshot = {
    caseId,
    policyVersion: caseRecord.policyVersion,
    status: caseRecord.status,
    riskRating: caseRecord.finalRiskRating ?? "incomplete",
    subject: primarySubject
      ? {
          id: primarySubject.id,
          displayName: primarySubject.displayName,
          legalName: primarySubject.legalName,
          entityType: primarySubject.entityType,
          jurisdiction: primarySubject.jurisdiction,
          registrationNumber: primarySubject.registrationNumber
        }
      : null,
    findings: findings.map((f) => ({
      id: f.id,
      category: f.category,
      status: f.status,
      title: f.title,
      evidenceTier: f.evidenceTier,
      createdAt: f.createdAt.toISOString()
    })),
    candidates: candidates.map((c) => ({
      id: c.id,
      sourceListId: c.sourceListId,
      matchState: c.matchState,
      reasoningLevel: c.reasoningLevel,
      assessmentSummary: c.assessmentSummary
    })),
    sourceCoverage: sourceCoverage.map((sc) => ({
      sourceDefinitionId: sc.sourceDefinitionId,
      coverageState: sc.coverageState
    })),
    riskDecisions: riskDecisions.map((rd) => ({
      id: rd.id,
      rating: rd.rating,
      decisionType: rd.decisionType,
      rationale: rd.rationale,
      createdAt: rd.createdAt.toISOString()
    })),
    eventCount: events.length
  };

  const reportHash = createHash("sha256")
    .update(JSON.stringify(stateSnapshot))
    .digest("hex");

  const canonicalPayload = { ...stateSnapshot, generatedAt };

  const latestReport = await db.report.findFirst({
    where: { caseId },
    orderBy: { version: "desc" }
  });
  const version = (latestReport?.version ?? 0) + 1;

  return {
    id: randomUUID(),
    caseId,
    version,
    status: "final",
    canonicalPayload,
    generatedFormats: ["json"],
    reportHash,
    generatedAt,
    generatedBy: "system"
  };
}
