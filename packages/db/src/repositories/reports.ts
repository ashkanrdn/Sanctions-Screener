import { randomUUID } from "node:crypto";

import type { Prisma, PrismaClient } from "@prisma/client";

import { reportSchema, type Report } from "@aml-dd/contracts";

import { jsonArrayToStringArray, jsonToRecord, normalizeDate, toPrismaJson } from "./shared";

type PrismaDb = PrismaClient | Prisma.TransactionClient;

export async function createReport(db: PrismaDb, report: Report): Promise<Report> {
  const row = await (db as PrismaClient).report.create({
    data: {
      id: report.id ?? randomUUID(),
      caseId: report.caseId,
      version: report.version,
      status: report.status,
      canonicalPayload: toPrismaJson(report.canonicalPayload),
      generatedFormats: toPrismaJson(report.generatedFormats),
      reportHash: report.reportHash ?? null,
      generatedAt: new Date(report.generatedAt),
      generatedBy: report.generatedBy
    }
  });

  return mapReport(row);
}

export async function getLatestReport(db: PrismaDb, caseId: string): Promise<Report | null> {
  const row = await (db as PrismaClient).report.findFirst({
    where: { caseId },
    orderBy: { version: "desc" }
  });

  return row ? mapReport(row) : null;
}

export async function listReports(db: PrismaDb, caseId: string): Promise<Report[]> {
  const rows = await (db as PrismaClient).report.findMany({
    where: { caseId },
    orderBy: { version: "asc" }
  });

  return rows.map(mapReport);
}

function mapReport(row: Prisma.ReportGetPayload<object>): Report {
  return reportSchema.parse({
    id: row.id,
    caseId: row.caseId,
    version: row.version,
    status: row.status,
    canonicalPayload: jsonToRecord(row.canonicalPayload),
    generatedFormats: jsonArrayToStringArray(row.generatedFormats),
    reportHash: row.reportHash ?? undefined,
    generatedAt: normalizeDate(row.generatedAt),
    generatedBy: row.generatedBy
  });
}
