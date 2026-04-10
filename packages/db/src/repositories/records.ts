import type {
  EvidenceTier,
  FindingCategory,
  FindingStatus,
  LeadStatus,
  LeadType,
  LeadVerificationOutcome,
  MatchState,
  OwnershipRelationshipType,
  OwnershipVerificationState,
  ReasoningLevel,
  RecommendedAction,
  RiskDecisionType,
  RiskRating,
  SourceCoverageState,
  SubjectEntityType,
  SubjectRole,
  Prisma,
  PrismaClient
} from "@prisma/client";
import {
  caseSubjectSchema,
  findingSchema,
  leadSchema,
  matchCandidateSchema,
  ownershipEdgeSchema,
  riskDecisionSchema,
  sourceCoverageSchema,
  type CaseSubject,
  type Finding,
  type Lead,
  type MatchCandidate,
  type OwnershipEdge,
  type RiskDecision,
  type SourceCoverage
} from "@aml-dd/contracts";

import {
  jsonArrayToStringArray,
  jsonToRecord,
  normalizeDate,
  numericToNumber,
  stringifyJson
} from "./shared";

type PrismaDb = PrismaClient | Prisma.TransactionClient;

function mapSubject(row: Prisma.CaseSubjectGetPayload<object>): CaseSubject {
  return caseSubjectSchema.parse({
    id: row.id,
    caseId: row.caseId,
    role: row.role,
    entityType: row.entityType,
    displayName: row.displayName,
    legalName: row.legalName ?? undefined,
    aliases: jsonArrayToStringArray(row.aliases),
    jurisdiction: row.jurisdiction ?? undefined,
    registrationNumber: row.registrationNumber ?? undefined,
    lei: row.lei ?? undefined,
    website: row.website ?? undefined,
    dateOfBirth: row.dateOfBirth ?? undefined,
    nationality: jsonArrayToStringArray(row.nationality),
    addresses: jsonArrayToStringArray(row.addresses),
    createdAt: normalizeDate(row.createdAt),
    updatedAt: normalizeDate(row.updatedAt)
  });
}

function mapLead(row: Prisma.LeadGetPayload<object>): Lead {
  return leadSchema.parse({
    id: row.id,
    caseId: row.caseId,
    subjectId: row.subjectId ?? undefined,
    leadType: row.leadType,
    title: row.title,
    summary: row.summary ?? undefined,
    url: row.url,
    sourceDomain: row.sourceDomain,
    language: row.language ?? undefined,
    jurisdictionHint: row.jurisdictionHint ?? undefined,
    discoveredBy: row.discoveredBy,
    discoveredAt: normalizeDate(row.discoveredAt),
    relevanceScore: numericToNumber(row.relevanceScore),
    status: row.status,
    verificationOutcome: row.verificationOutcome ?? undefined,
    convertedToType: row.convertedToType ?? undefined,
    convertedToId: row.convertedToId ?? undefined,
    artifactRefs: jsonArrayToStringArray(row.artifactRefs),
    sourceRefs: jsonArrayToStringArray(row.sourceRefs)
  });
}

function mapFinding(row: Prisma.FindingGetPayload<object>): Finding {
  return findingSchema.parse({
    id: row.id,
    caseId: row.caseId,
    subjectId: row.subjectId ?? undefined,
    category: row.category,
    status: row.status,
    evidenceTier: row.evidenceTier,
    title: row.title,
    summary: row.summary,
    sourceRefs: jsonArrayToStringArray(row.sourceRefs),
    artifactRefs: jsonArrayToStringArray(row.artifactRefs),
    relatedMatchCandidateIds: jsonArrayToStringArray(
      row.relatedMatchCandidateIds
    ),
    relatedOwnershipEdgeIds: jsonArrayToStringArray(
      row.relatedOwnershipEdgeIds
    ),
    createdBy: row.createdBy,
    createdAt: normalizeDate(row.createdAt),
    dispositionByUserId: row.dispositionByUserId ?? undefined,
    dispositionAt:
      row.dispositionAt === null || row.dispositionAt === undefined
        ? undefined
        : normalizeDate(row.dispositionAt),
    dispositionReasonCode: row.dispositionReasonCode ?? undefined,
    dispositionNote: row.dispositionNote ?? undefined
  });
}

function mapMatchCandidate(
  row: Prisma.MatchCandidateGetPayload<object>
): MatchCandidate {
  return matchCandidateSchema.parse({
    id: row.id,
    caseId: row.caseId,
    subjectId: row.subjectId,
    sourceListId: row.sourceListId,
    sourceSnapshotId: row.sourceSnapshotId,
    sourceEntityId: row.sourceEntityId,
    queryVariant: row.queryVariant,
    matchState: row.matchState,
    reasoningLevel: row.reasoningLevel,
    scores: jsonToRecord(row.scores),
    matchedFields: jsonToRecord(row.matchedFields),
    conflictingFields: jsonToRecord(row.conflictingFields),
    missingFields: jsonArrayToStringArray(row.missingFields),
    assessmentSummary: row.assessmentSummary,
    recommendedAction: row.recommendedAction,
    assessedBy: row.assessedBy,
    assessedAt: normalizeDate(row.assessedAt)
  });
}

function mapOwnershipEdge(
  row: Prisma.OwnershipEdgeGetPayload<object>
): OwnershipEdge {
  return ownershipEdgeSchema.parse({
    id: row.id,
    caseId: row.caseId,
    fromSubjectId: row.fromSubjectId,
    toSubjectId: row.toSubjectId,
    relationshipType: row.relationshipType,
    verificationState: row.verificationState,
    percentage: numericToNumber(row.percentage),
    percentageBasis: row.percentageBasis ?? undefined,
    effectiveDate: row.effectiveDate ?? undefined,
    endDate: row.endDate ?? undefined,
    evidenceTier: row.evidenceTier,
    sourceRefs: jsonArrayToStringArray(row.sourceRefs),
    artifactRefs: jsonArrayToStringArray(row.artifactRefs),
    createdBy: row.createdBy ?? undefined,
    createdAt:
      row.createdAt === null || row.createdAt === undefined
        ? undefined
        : normalizeDate(row.createdAt),
    dispositionByUserId: row.dispositionByUserId ?? undefined,
    dispositionAt:
      row.dispositionAt === null || row.dispositionAt === undefined
        ? undefined
        : normalizeDate(row.dispositionAt),
    dispositionReasonCode: row.dispositionReasonCode ?? undefined,
    dispositionNote: row.dispositionNote ?? undefined
  });
}

function mapSourceCoverage(
  row: Prisma.SourceCoverageGetPayload<object>
): SourceCoverage {
  return sourceCoverageSchema.parse({
    id: row.id,
    caseId: row.caseId,
    sourceDefinitionId: row.sourceDefinitionId,
    sourceSnapshotId: row.sourceSnapshotId ?? undefined,
    coverageState: row.coverageState,
    requiredByPolicy: row.requiredByPolicy,
    blocksFinalLowRisk: row.blocksFinalLowRisk,
    searchedAt:
      row.searchedAt === null || row.searchedAt === undefined
        ? undefined
        : normalizeDate(row.searchedAt),
    querySummary: row.querySummary ?? undefined,
    variantsUsed: jsonArrayToStringArray(row.variantsUsed),
    errorCode: row.errorCode ?? undefined,
    errorSummary: row.errorSummary ?? undefined,
    artifactRefs: jsonArrayToStringArray(row.artifactRefs)
  });
}

function mapRiskDecision(
  row: Prisma.RiskDecisionGetPayload<object>
): RiskDecision {
  return riskDecisionSchema.parse({
    id: row.id,
    caseId: row.caseId,
    policyVersion: row.policyVersion,
    rating: row.rating,
    decisionType: row.decisionType,
    ruleId: row.ruleId,
    ruleInputs: jsonToRecord(row.ruleInputs),
    output: jsonToRecord(row.output),
    rationale: row.rationale,
    relatedFindingIds: jsonArrayToStringArray(row.relatedFindingIds),
    relatedMatchCandidateIds: jsonArrayToStringArray(
      row.relatedMatchCandidateIds
    ),
    relatedOwnershipEdgeIds: jsonArrayToStringArray(
      row.relatedOwnershipEdgeIds
    ),
    relatedSourceCoverageIds: jsonArrayToStringArray(
      row.relatedSourceCoverageIds
    ),
    createdAt: normalizeDate(row.createdAt),
    createdBy: row.createdBy
  });
}

export async function createCaseSubject(
  db: PrismaDb,
  input: CaseSubject
): Promise<CaseSubject> {
  const created = await db.caseSubject.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      role: input.role as SubjectRole,
      entityType: input.entityType as SubjectEntityType,
      displayName: input.displayName,
      legalName: input.legalName ?? null,
      jurisdiction: input.jurisdiction ?? null,
      registrationNumber: input.registrationNumber ?? null,
      lei: input.lei ?? null,
      website: input.website ?? null,
      dateOfBirth: input.dateOfBirth ?? null,
      aliases: stringifyJson(input.aliases),
      nationality: stringifyJson(input.nationality ?? []),
      addresses: stringifyJson(input.addresses ?? [])
    }
  });

  return mapSubject(created);
}

export async function getCaseSubjectById(
  db: PrismaDb,
  id: string
): Promise<CaseSubject | null> {
  const row = await db.caseSubject.findUnique({ where: { id } });
  return row ? mapSubject(row) : null;
}

export async function createLead(db: PrismaDb, input: Lead): Promise<Lead> {
  const created = await db.lead.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      subjectId: input.subjectId ?? null,
      leadType: input.leadType as LeadType,
      title: input.title,
      summary: input.summary ?? null,
      url: input.url,
      sourceDomain: input.sourceDomain,
      language: input.language ?? null,
      jurisdictionHint: input.jurisdictionHint ?? null,
      discoveredBy: input.discoveredBy,
      discoveredAt: new Date(input.discoveredAt),
      relevanceScore: input.relevanceScore ?? null,
      status: input.status as LeadStatus,
      verificationOutcome:
        input.verificationOutcome as
          | LeadVerificationOutcome
          | undefined,
      convertedToType: input.convertedToType ?? null,
      convertedToId: input.convertedToId ?? null,
      artifactRefs: stringifyJson(input.artifactRefs),
      sourceRefs: stringifyJson(input.sourceRefs)
    }
  });

  return mapLead(created);
}

export async function getLeadById(db: PrismaDb, id: string): Promise<Lead | null> {
  const row = await db.lead.findUnique({ where: { id } });
  return row ? mapLead(row) : null;
}

export async function createFinding(
  db: PrismaDb,
  input: Finding
): Promise<Finding> {
  const created = await db.finding.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      subjectId: input.subjectId ?? null,
      category: input.category as FindingCategory,
      status: input.status as FindingStatus,
      evidenceTier: input.evidenceTier as EvidenceTier,
      title: input.title,
      summary: input.summary,
      sourceRefs: stringifyJson(input.sourceRefs),
      artifactRefs: stringifyJson(input.artifactRefs),
      relatedMatchCandidateIds: stringifyJson(input.relatedMatchCandidateIds),
      relatedOwnershipEdgeIds: stringifyJson(input.relatedOwnershipEdgeIds),
      createdBy: input.createdBy,
      createdAt: new Date(input.createdAt),
      dispositionByUserId: input.dispositionByUserId ?? null,
      dispositionAt: input.dispositionAt ? new Date(input.dispositionAt) : null,
      dispositionReasonCode: input.dispositionReasonCode ?? null,
      dispositionNote: input.dispositionNote ?? null
    }
  });

  return mapFinding(created);
}

export async function getFindingById(
  db: PrismaDb,
  id: string
): Promise<Finding | null> {
  const row = await db.finding.findUnique({ where: { id } });
  return row ? mapFinding(row) : null;
}

export async function createMatchCandidate(
  db: PrismaDb,
  input: MatchCandidate
): Promise<MatchCandidate> {
  const created = await db.matchCandidate.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      subjectId: input.subjectId,
      sourceListId: input.sourceListId,
      sourceSnapshotId: input.sourceSnapshotId,
      sourceEntityId: input.sourceEntityId,
      queryVariant: input.queryVariant,
      matchState: input.matchState as MatchState,
      reasoningLevel: input.reasoningLevel as ReasoningLevel,
      scores: stringifyJson(input.scores),
      matchedFields: stringifyJson(input.matchedFields),
      conflictingFields: stringifyJson(input.conflictingFields),
      missingFields: stringifyJson(input.missingFields),
      assessmentSummary: input.assessmentSummary,
      recommendedAction: input.recommendedAction as RecommendedAction,
      assessedBy: input.assessedBy,
      assessedAt: new Date(input.assessedAt)
    }
  });

  return mapMatchCandidate(created);
}

export async function getMatchCandidateById(
  db: PrismaDb,
  id: string
): Promise<MatchCandidate | null> {
  const row = await db.matchCandidate.findUnique({ where: { id } });
  return row ? mapMatchCandidate(row) : null;
}

export async function createOwnershipEdge(
  db: PrismaDb,
  input: OwnershipEdge
): Promise<OwnershipEdge> {
  const created = await db.ownershipEdge.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      fromSubjectId: input.fromSubjectId,
      toSubjectId: input.toSubjectId,
      relationshipType: input.relationshipType as OwnershipRelationshipType,
      verificationState: input.verificationState as OwnershipVerificationState,
      percentage: input.percentage ?? null,
      percentageBasis: input.percentageBasis ?? null,
      effectiveDate: input.effectiveDate ?? null,
      endDate: input.endDate ?? null,
      evidenceTier: input.evidenceTier as EvidenceTier,
      sourceRefs: stringifyJson(input.sourceRefs),
      artifactRefs: stringifyJson(input.artifactRefs),
      createdBy: input.createdBy ?? null,
      createdAt: input.createdAt ? new Date(input.createdAt) : null,
      dispositionByUserId: input.dispositionByUserId ?? null,
      dispositionAt: input.dispositionAt ? new Date(input.dispositionAt) : null,
      dispositionReasonCode: input.dispositionReasonCode ?? null,
      dispositionNote: input.dispositionNote ?? null
    }
  });

  return mapOwnershipEdge(created);
}

export async function getOwnershipEdgeById(
  db: PrismaDb,
  id: string
): Promise<OwnershipEdge | null> {
  const row = await db.ownershipEdge.findUnique({ where: { id } });
  return row ? mapOwnershipEdge(row) : null;
}

export async function createSourceCoverage(
  db: PrismaDb,
  input: SourceCoverage
): Promise<SourceCoverage> {
  const created = await db.sourceCoverage.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      sourceDefinitionId: input.sourceDefinitionId,
      sourceSnapshotId: input.sourceSnapshotId ?? null,
      coverageState: input.coverageState as SourceCoverageState,
      requiredByPolicy: input.requiredByPolicy,
      blocksFinalLowRisk: input.blocksFinalLowRisk,
      searchedAt: input.searchedAt ? new Date(input.searchedAt) : null,
      querySummary: input.querySummary ?? null,
      variantsUsed: stringifyJson(input.variantsUsed ?? []),
      errorCode: input.errorCode ?? null,
      errorSummary: input.errorSummary ?? null,
      artifactRefs: stringifyJson(input.artifactRefs)
    }
  });

  return mapSourceCoverage(created);
}

export async function getSourceCoverageById(
  db: PrismaDb,
  id: string
): Promise<SourceCoverage | null> {
  const row = await db.sourceCoverage.findUnique({ where: { id } });
  return row ? mapSourceCoverage(row) : null;
}

export async function createRiskDecision(
  db: PrismaDb,
  input: RiskDecision
): Promise<RiskDecision> {
  const created = await db.riskDecision.create({
    data: {
      id: input.id,
      caseId: input.caseId,
      policyVersion: input.policyVersion,
      rating: input.rating as RiskRating,
      decisionType: input.decisionType as RiskDecisionType,
      ruleId: input.ruleId,
      ruleInputs: stringifyJson(input.ruleInputs),
      output: stringifyJson(input.output),
      rationale: input.rationale,
      relatedFindingIds: stringifyJson(input.relatedFindingIds ?? []),
      relatedMatchCandidateIds: stringifyJson(input.relatedMatchCandidateIds ?? []),
      relatedOwnershipEdgeIds: stringifyJson(input.relatedOwnershipEdgeIds ?? []),
      relatedSourceCoverageIds: stringifyJson(input.relatedSourceCoverageIds ?? []),
      createdAt: new Date(input.createdAt),
      createdBy: input.createdBy
    }
  });

  return mapRiskDecision(created);
}

export async function getRiskDecisionById(
  db: PrismaDb,
  id: string
): Promise<RiskDecision | null> {
  const row = await db.riskDecision.findUnique({ where: { id } });
  return row ? mapRiskDecision(row) : null;
}
