import type {
  Case,
  CaseEvent,
  CaseSubject,
  Prisma,
  PrismaClient
} from "@prisma/client";

import type {
  Case as CaseContract,
  CaseEvent as CaseEventContract,
  CaseSubject as CaseSubjectContract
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
