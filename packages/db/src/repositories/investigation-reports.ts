import { randomUUID } from "node:crypto";

import { Prisma } from "@prisma/client";
import type { Prisma as PrismaTypes, PrismaClient } from "@prisma/client";

import type { InvestigationReport } from "@aml-dd/contracts";

import { normalizeDate, toPrismaJson } from "./shared";

type PrismaDb = PrismaClient | Prisma.TransactionClient;

const INVESTIGATION_REPORT_VERSION_RETRIES = 12;

function isRetryableUniqueCreate(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Next monotonic version for this case (1-based). Uses max(version), not count — count can diverge after gaps or deletes. */
export async function getNextInvestigationReportVersion(
  db: PrismaDb,
  caseId: string
): Promise<number> {
  const agg = await (db as PrismaClient).investigationReport.aggregate({
    where: { caseId },
    _max: { version: true }
  });
  return (agg._max.version ?? 0) + 1;
}

export async function createInvestigationReport(
  db: PrismaDb,
  report: InvestigationReport
): Promise<InvestigationReport> {
  let attempt: InvestigationReport = { ...report, id: report.id ?? randomUUID() };

  for (let i = 0; i < INVESTIGATION_REPORT_VERSION_RETRIES; i++) {
    try {
      const row = await (db as PrismaClient).investigationReport.create({
        data: {
          id: attempt.id,
          caseId: attempt.caseId,
          version: attempt.version,
          status: attempt.status,
          narrative: attempt.narrative,
          executiveSummary: attempt.executiveSummary,
          keyFindings: toPrismaJson(attempt.keyFindings),
          sources: toPrismaJson(attempt.sources),
          coordinatorTrace: toPrismaJson(attempt.coordinatorTrace),
          specialistOutputs: toPrismaJson(attempt.specialistOutputs),
          triggeredSignals: toPrismaJson(attempt.triggeredSignals),
          generatedAt: new Date(attempt.generatedAt),
          generatedBy: attempt.generatedBy
        }
      });

      return mapInvestigationReport(row);
    } catch (e) {
      if (!isRetryableUniqueCreate(e) || i === INVESTIGATION_REPORT_VERSION_RETRIES - 1) {
        throw e;
      }
      const next = await getNextInvestigationReportVersion(db, attempt.caseId);
      attempt = { ...attempt, version: next, id: randomUUID() };
    }
  }

  throw new Error("createInvestigationReport: exhausted version retries");
}

export async function getLatestInvestigationReport(
  db: PrismaDb,
  caseId: string
): Promise<InvestigationReport | null> {
  const row = await (db as PrismaClient).investigationReport.findFirst({
    where: { caseId },
    orderBy: { version: "desc" }
  });

  return row ? mapInvestigationReport(row) : null;
}

export async function listInvestigationReports(
  db: PrismaDb,
  caseId: string
): Promise<InvestigationReport[]> {
  const rows = await (db as PrismaClient).investigationReport.findMany({
    where: { caseId },
    orderBy: { version: "asc" }
  });

  return rows.map(mapInvestigationReport);
}

function mapInvestigationReport(
  row: PrismaTypes.InvestigationReportGetPayload<object>
): InvestigationReport {
  return {
    id: row.id,
    caseId: row.caseId,
    version: row.version,
    status: row.status as "draft" | "final",
    narrative: row.narrative,
    executiveSummary: row.executiveSummary,
    keyFindings: Array.isArray(row.keyFindings)
      ? (row.keyFindings as InvestigationReport["keyFindings"])
      : [],
    sources: Array.isArray(row.sources)
      ? (row.sources as InvestigationReport["sources"])
      : [],
    coordinatorTrace: Array.isArray(row.coordinatorTrace)
      ? (row.coordinatorTrace as InvestigationReport["coordinatorTrace"])
      : [],
    specialistOutputs:
      row.specialistOutputs && typeof row.specialistOutputs === "object" && !Array.isArray(row.specialistOutputs)
        ? (row.specialistOutputs as InvestigationReport["specialistOutputs"])
        : {},
    triggeredSignals: Array.isArray(row.triggeredSignals)
      ? row.triggeredSignals.map((value) => String(value))
      : [],
    generatedAt: normalizeDate(row.generatedAt),
    generatedBy: row.generatedBy
  };
}
