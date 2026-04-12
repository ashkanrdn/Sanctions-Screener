import { isHighRiskJurisdiction, type RiskSignalResult } from "@aml-dd/workflow";
import type { prisma } from "@aml-dd/db";

type WorkerDb = typeof prisma;

export async function evaluateRiskSignals(
  db: WorkerDb,
  caseId: string
): Promise<RiskSignalResult> {
  const triggeredSignals: string[] = [];

  const [candidates, leads, riskDecisions, sourceCoverages, subject, ownershipEdges] =
    await Promise.all([
      db.matchCandidate.findMany({
        where: { caseId },
        select: { matchState: true }
      }),
      db.lead.findMany({
        where: { caseId },
        select: { leadType: true }
      }),
      db.riskDecision.findMany({
        where: { caseId },
        select: { rating: true }
      }),
      db.sourceCoverage.findMany({
        where: { caseId },
        select: { coverageState: true, requiredByPolicy: true }
      }),
      db.caseSubject.findFirst({
        where: { caseId },
        select: { jurisdiction: true, registrationNumber: true }
      }),
      db.ownershipEdge.findMany({
        where: { caseId },
        select: { id: true }
      })
    ]);

  // Confirmed hit → skip deep investigation entirely
  const hasConfirmedHit = candidates.some((c) => c.matchState === "confirmed_hit");
  if (hasConfirmedHit) {
    return { shouldRunDeepInvestigation: false, triggeredSignals: [], reason: "confirmed_hit" };
  }

  // Sanctions ambiguity
  const hasAmbiguousHit = candidates.some(
    (c) => c.matchState === "possible_hit" || c.matchState === "inconclusive"
  );
  if (hasAmbiguousHit) triggeredSignals.push("sanctions_ambiguity");

  // High-risk jurisdiction
  if (isHighRiskJurisdiction(subject?.jurisdiction)) {
    triggeredSignals.push("high_risk_jurisdiction");
  }

  // Entity unverified (no registration number + no ownership edges)
  if (!subject?.registrationNumber && ownershipEdges.length === 0) {
    triggeredSignals.push("entity_unverified");
  }

  // Adverse media leads
  if (leads.some((l) => l.leadType === "adverse_media")) {
    triggeredSignals.push("adverse_media_found");
  }

  // Opaque ownership
  if (ownershipEdges.length === 0) {
    triggeredSignals.push("ownership_opaque");
  }

  // Incomplete coverage
  const hasIncompleteCoverage = riskDecisions.some((r) => r.rating === "incomplete");
  const hasBlockedSources = sourceCoverages.some(
    (s) =>
      s.requiredByPolicy &&
      (s.coverageState === "unavailable" ||
        s.coverageState === "blocked" ||
        s.coverageState === "error")
  );
  if (hasIncompleteCoverage || hasBlockedSources) {
    triggeredSignals.push("incomplete_coverage");
  }

  if (triggeredSignals.length === 0) {
    return { shouldRunDeepInvestigation: false, triggeredSignals: [], reason: "clean" };
  }

  return { shouldRunDeepInvestigation: true, triggeredSignals, reason: "grey_zone" };
}
