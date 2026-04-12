import type {
  Case,
  CaseEvent,
  Finding,
  Lead,
  MatchCandidate,
  CaseSubject,
  Prisma,
  PrismaClient,
  RiskDecision,
  SourceCoverage
} from "@prisma/client";

import type {
  Case as CaseContract,
  CaseEvent as CaseEventContract,
  CaseSubject as CaseSubjectContract,
  Finding as FindingContract,
  Lead as LeadContract,
  MatchCandidate as MatchCandidateContract,
  RiskDecision as RiskDecisionContract,
  SourceCoverage as SourceCoverageContract
} from "@aml-dd/contracts";

export type PrismaDb = PrismaClient | Prisma.TransactionClient;

export function serializeCase(caseRecord: Case): CaseContract {
  return {
    id: caseRecord.id,
    status: caseRecord.status,
    ownerUserId: caseRecord.ownerUserId,
    mode: caseRecord.mode,
    policyVersion: caseRecord.policyVersion,
    primarySubjectId: caseRecord.primarySubjectId,
    isArchived: caseRecord.isArchived,
    sourceSnapshotSetId: caseRecord.sourceSnapshotSetId ?? undefined,
    currentPhase: caseRecord.currentPhase ?? undefined,
    finalRiskRating: caseRecord.finalRiskRating ?? undefined,
    analystOverrideApplied: caseRecord.analystOverrideApplied,
    createdAt: caseRecord.createdAt.toISOString(),
    updatedAt: caseRecord.updatedAt.toISOString(),
    finalizedAt: caseRecord.finalizedAt?.toISOString()
  };
}

export function serializeCaseSubject(subject: CaseSubject): CaseSubjectContract {
  return {
    id: subject.id,
    caseId: subject.caseId,
    role: subject.role,
    entityType: subject.entityType,
    displayName: subject.displayName,
    legalName: subject.legalName ?? undefined,
    aliases: parseJsonArray(subject.aliases),
    jurisdiction: subject.jurisdiction ?? undefined,
    registrationNumber: subject.registrationNumber ?? undefined,
    lei: subject.lei ?? undefined,
    website: subject.website ?? undefined,
    dateOfBirth: subject.dateOfBirth ?? undefined,
    nationality: parseJsonArray(subject.nationality),
    addresses: parseJsonArray(subject.addresses),
    createdAt: subject.createdAt.toISOString(),
    updatedAt: subject.updatedAt.toISOString()
  };
}

export function serializeCaseEvent(event: CaseEvent): CaseEventContract {
  return {
    id: event.id,
    caseId: event.caseId,
    actorType: event.actorType,
    actorId: event.actorId ?? undefined,
    eventType: event.eventType,
    summary: event.summary,
    payload: parseJsonRecord(event.payload),
    createdAt: event.createdAt.toISOString()
  };
}

export function serializeFinding(finding: Finding): FindingContract {
  return {
    id: finding.id,
    caseId: finding.caseId,
    subjectId: finding.subjectId ?? undefined,
    category: finding.category,
    status: finding.status,
    evidenceTier: finding.evidenceTier,
    title: finding.title,
    summary: finding.summary,
    sourceRefs: parseJsonArray(finding.sourceRefs),
    artifactRefs: parseJsonArray(finding.artifactRefs),
    relatedMatchCandidateIds: parseJsonArray(finding.relatedMatchCandidateIds),
    relatedOwnershipEdgeIds: parseJsonArray(finding.relatedOwnershipEdgeIds),
    createdBy: finding.createdBy as FindingContract["createdBy"],
    createdAt: finding.createdAt.toISOString(),
    dispositionByUserId: finding.dispositionByUserId ?? undefined,
    dispositionAt: finding.dispositionAt?.toISOString(),
    dispositionReasonCode: finding.dispositionReasonCode ?? undefined,
    dispositionNote: finding.dispositionNote ?? undefined
  };
}

export function serializeLead(lead: Lead): LeadContract {
  return {
    id: lead.id,
    caseId: lead.caseId,
    subjectId: lead.subjectId ?? undefined,
    leadType: lead.leadType,
    title: lead.title,
    summary: lead.summary ?? undefined,
    url: lead.url,
    sourceDomain: lead.sourceDomain,
    language: lead.language ?? undefined,
    jurisdictionHint: lead.jurisdictionHint ?? undefined,
    discoveredBy: lead.discoveredBy as LeadContract["discoveredBy"],
    discoveredAt: lead.discoveredAt.toISOString(),
    relevanceScore:
      lead.relevanceScore === null || lead.relevanceScore === undefined
        ? undefined
        : Number(lead.relevanceScore),
    status: lead.status,
    verificationOutcome: lead.verificationOutcome ?? undefined,
    convertedToType: lead.convertedToType as LeadContract["convertedToType"],
    convertedToId: lead.convertedToId ?? undefined,
    artifactRefs: parseJsonArray(lead.artifactRefs),
    sourceRefs: parseJsonArray(lead.sourceRefs)
  };
}

export function serializeMatchCandidate(
  candidate: MatchCandidate
): MatchCandidateContract {
  return {
    id: candidate.id,
    caseId: candidate.caseId,
    subjectId: candidate.subjectId,
    sourceListId: candidate.sourceListId,
    sourceSnapshotId: candidate.sourceSnapshotId,
    sourceEntityId: candidate.sourceEntityId,
    queryVariant: candidate.queryVariant,
    matchState: candidate.matchState,
    reasoningLevel: candidate.reasoningLevel,
    scores: parseJsonRecord(candidate.scores),
    matchedFields: parseJsonRecord(candidate.matchedFields),
    conflictingFields: parseJsonRecord(candidate.conflictingFields),
    missingFields: parseJsonArray(candidate.missingFields),
    assessmentSummary: candidate.assessmentSummary,
    recommendedAction: candidate.recommendedAction,
    assessedBy: candidate.assessedBy as MatchCandidateContract["assessedBy"],
    assessedAt: candidate.assessedAt.toISOString()
  };
}

export function serializeSourceCoverage(
  coverage: SourceCoverage
): SourceCoverageContract {
  return {
    id: coverage.id,
    caseId: coverage.caseId,
    sourceDefinitionId: coverage.sourceDefinitionId,
    sourceSnapshotId: coverage.sourceSnapshotId ?? undefined,
    coverageState: coverage.coverageState,
    requiredByPolicy: coverage.requiredByPolicy,
    blocksFinalLowRisk: coverage.blocksFinalLowRisk,
    searchedAt: coverage.searchedAt?.toISOString(),
    querySummary: coverage.querySummary ?? undefined,
    variantsUsed: parseJsonArray(coverage.variantsUsed),
    errorCode: coverage.errorCode ?? undefined,
    errorSummary: coverage.errorSummary ?? undefined,
    artifactRefs: parseJsonArray(coverage.artifactRefs)
  };
}

export function serializeRiskDecision(
  decision: RiskDecision
): RiskDecisionContract {
  return {
    id: decision.id,
    caseId: decision.caseId,
    policyVersion: decision.policyVersion,
    rating: decision.rating,
    decisionType: decision.decisionType,
    ruleId: decision.ruleId,
    ruleInputs: parseJsonRecord(decision.ruleInputs),
    output: parseJsonRecord(decision.output),
    rationale: decision.rationale,
    relatedFindingIds: parseJsonArray(decision.relatedFindingIds),
    relatedMatchCandidateIds: parseJsonArray(decision.relatedMatchCandidateIds),
    relatedOwnershipEdgeIds: parseJsonArray(decision.relatedOwnershipEdgeIds),
    relatedSourceCoverageIds: parseJsonArray(decision.relatedSourceCoverageIds),
    createdAt: decision.createdAt.toISOString(),
    createdBy: decision.createdBy as RiskDecisionContract["createdBy"]
  };
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }

  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function parseJsonRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
