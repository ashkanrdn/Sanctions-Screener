import { randomUUID } from "node:crypto";

import type { Prisma, PrismaClient } from "@prisma/client";

import type { InvestigationReport } from "@aml-dd/contracts";

import { normalizeDate, toPrismaJson } from "./shared";

type PrismaDb = PrismaClient | Prisma.TransactionClient;

export async function createInvestigationReport(
  db: PrismaDb,
  report: InvestigationReport
): Promise<InvestigationReport> {
  const row = await (db as PrismaClient).investigationReport.create({
    data: {
      id: report.id ?? randomUUID(),
      caseId: report.caseId,
      version: report.version,
      status: report.status,
      narrative: report.narrative,
      executiveSummary: report.executiveSummary,
      keyFindings: toPrismaJson(report.keyFindings),
      sources: toPrismaJson(report.sources),
      coordinatorTrace: toPrismaJson(report.coordinatorTrace),
      specialistOutputs: toPrismaJson(report.specialistOutputs),
      triggeredSignals: toPrismaJson(report.triggeredSignals),
      generatedAt: new Date(report.generatedAt),
      generatedBy: report.generatedBy
    }
  });

  return mapInvestigationReport(row);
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
  row: Prisma.InvestigationReportGetPayload<object>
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
