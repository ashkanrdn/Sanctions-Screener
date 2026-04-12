import type {
  Case,
  CaseEvent,
  CaseStatus,
  CaseEventActorType,
  CaseMode,
  RiskRating,
  Prisma,
  PrismaClient
} from "@prisma/client";
import {
  caseEventSchema,
  caseSchema,
  type Case as CaseContract,
  type CaseEvent as CaseEventContract
} from "@aml-dd/contracts";

import { jsonToRecord, normalizeDate, toPrismaJson } from "./shared";

type PrismaDb = PrismaClient | Prisma.TransactionClient;

function mapCase(row: Case): CaseContract {
  return caseSchema.parse({
    id: row.id,
    status: row.status,
    ownerUserId: row.ownerUserId,
    mode: row.mode,
    policyVersion: row.policyVersion,
    primarySubjectId: row.primarySubjectId,
    isArchived: row.isArchived,
    sourceSnapshotSetId: row.sourceSnapshotSetId ?? undefined,
    currentPhase: row.currentPhase ?? undefined,
    finalRiskRating: row.finalRiskRating ?? undefined,
    analystOverrideApplied: row.analystOverrideApplied,
    createdAt: normalizeDate(row.createdAt),
    updatedAt: normalizeDate(row.updatedAt),
    finalizedAt:
      row.finalizedAt === null || row.finalizedAt === undefined
        ? undefined
        : normalizeDate(row.finalizedAt)
  });
}

function mapCaseEvent(row: CaseEvent): CaseEventContract {
  return caseEventSchema.parse({
    id: row.id,
    caseId: row.caseId,
    actorType: row.actorType,
    actorId: row.actorId ?? undefined,
    eventType: row.eventType,
    summary: row.summary,
    payload: jsonToRecord(row.payload),
    createdAt: normalizeDate(row.createdAt)
  });
}

function toPrismaCaseStatus(status: CaseContract["status"]): CaseStatus {
  return status as CaseStatus;
}

export async function createCase(
  db: PrismaDb,
  input: Omit<CaseContract, "isArchived"> & { isArchived?: boolean }
): Promise<CaseContract> {
  const created = await db.case.create({
    data: {
      id: input.id,
      status: toPrismaCaseStatus(input.status),
      ownerUserId: input.ownerUserId,
      mode: input.mode as CaseMode,
      policyVersion: input.policyVersion,
      primarySubjectId: input.primarySubjectId,
      isArchived: input.isArchived ?? false,
      sourceSnapshotSetId: input.sourceSnapshotSetId ?? null,
      currentPhase: input.currentPhase ?? null,
      finalRiskRating: input.finalRiskRating as RiskRating | undefined,
      analystOverrideApplied: input.analystOverrideApplied,
      createdAt: new Date(input.createdAt),
      updatedAt: new Date(input.updatedAt),
      finalizedAt: input.finalizedAt ? new Date(input.finalizedAt) : null
    }
  });

  return mapCase(created);
}

export async function getCaseById(
  db: PrismaDb,
  caseId: string
): Promise<CaseContract | null> {
  const row = await db.case.findUnique({
    where: { id: caseId }
  });

  return row ? mapCase(row) : null;
}

export async function appendCaseEvent(
  db: PrismaDb,
  event: CaseEventContract
): Promise<CaseEventContract> {
  const created = await db.caseEvent.create({
    data: {
      id: event.id,
      caseId: event.caseId,
      actorType: event.actorType as CaseEventActorType,
      actorId: event.actorId ?? null,
      eventType: event.eventType,
      summary: event.summary,
      payload: toPrismaJson(event.payload),
      createdAt: new Date(event.createdAt)
    }
  });

  return mapCaseEvent(created);
}
