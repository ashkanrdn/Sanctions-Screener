import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  appendCaseEvent,
  createCase,
  createCaseSubject,
  createPrismaClient,
  seedDefaults
} from "@aml-dd/db";
import {
  buildScreeningProfileSummary,
  buildWorkflowHeader,
  createWorkflowEvent,
  type ScreeningProfileSummary,
  type WorkflowPhase
} from "@aml-dd/workflow";

import type { PrismaDb } from "./serializers";
import {
  serializeCase,
  serializeCaseEvent,
  serializeCaseSubject
} from "./serializers";

const createCaseInputSchema = z.object({
  name: z.string().min(2),
  jurisdiction: z.string().min(2).default("GB"),
  website: z.string().trim().optional().default(""),
  mode: z.enum(["quick_screen", "enhanced_dd"]).default("quick_screen")
});

export type CaseListItem = {
  id: string;
  name: string;
  status: string;
  mode: string;
  riskLabel: string;
  stageLabel: string;
  updatedAt: string;
};

export type CaseReviewData = {
  caseRecord: ReturnType<typeof serializeCase>;
  primarySubject: ReturnType<typeof serializeCaseSubject> | null;
  screeningProfile: ScreeningProfileSummary;
  workflowHeader: ReturnType<typeof buildWorkflowHeader>;
  events: ReturnType<typeof serializeCaseEvent>[];
  groupedResults: Array<{
    title: string;
    description: string;
    count: number;
  }>;
};

export async function listCases(db?: PrismaDb): Promise<CaseListItem[]> {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const cases = await dbClient.case.findMany({
      orderBy: {
        updatedAt: "desc"
      }
    });

    const subjects = await dbClient.caseSubject.findMany({
      where: {
        id: {
          in: cases.map((caseRecord) => caseRecord.primarySubjectId)
        }
      }
    });

    const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));

    return cases.map((caseRecord) => {
      const subject = subjectById.get(caseRecord.primarySubjectId);

      return {
        id: caseRecord.id,
        name: subject?.displayName ?? caseRecord.primarySubjectId,
        status: caseRecord.status,
        mode: caseRecord.mode,
        riskLabel: caseRecord.finalRiskRating ?? "incomplete",
        stageLabel: caseRecord.currentPhase ?? "Not started",
        updatedAt: caseRecord.updatedAt.toISOString()
      };
    });
  });
}

export async function createCaseFromInput(
  input: unknown,
  db?: PrismaDb
) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const parsed = createCaseInputSchema.parse(input);
    const subjectId = randomUUID();
    const caseId = randomUUID();
    const now = new Date().toISOString();

    const createdCase = await createCase(dbClient, {
      id: caseId,
      status: "draft",
      ownerUserId: "user-analyst-1",
      mode: parsed.mode,
      policyVersion: "policy.v1",
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    const subject = await createCaseSubject(dbClient, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: "organization",
      displayName: parsed.name,
      legalName: parsed.name,
      aliases: [],
      jurisdiction: parsed.jurisdiction,
      website: parsed.website || undefined
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      eventType: "case_created",
      summary: `Case created for ${parsed.name}`,
      payload: {
        subjectId,
        jurisdiction: parsed.jurisdiction,
        mode: parsed.mode
      },
      createdAt: now
    });

    return {
      caseRecord: createdCase,
      primarySubject: subject
    };
  });
}

export async function startCase(caseId: string, db?: PrismaDb) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const current = await dbClient.case.findUnique({ where: { id: caseId } });
    if (!current) {
      throw new Error("Case not found");
    }

    const updated = await dbClient.case.update({
      where: { id: caseId },
      data: {
        status: "queued",
        updatedAt: new Date()
      }
    });

    const now = new Date().toISOString();
    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      eventType: "case_started",
      summary: "Case queued for workflow processing",
      payload: {
        previousStatus: current.status,
        nextStatus: updated.status
      },
      createdAt: now
    });

    return serializeCase(updated);
  });
}

export async function cancelCase(caseId: string, db?: PrismaDb) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const current = await dbClient.case.findUnique({ where: { id: caseId } });
    if (!current) {
      throw new Error("Case not found");
    }

    const updated = await dbClient.case.update({
      where: { id: caseId },
      data: {
        status: "cancelled",
        updatedAt: new Date()
      }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      eventType: "case_cancelled",
      summary: "Case cancelled by analyst",
      payload: {
        previousStatus: current.status
      },
      createdAt: new Date().toISOString()
    });

    return serializeCase(updated);
  });
}

export async function getCaseReviewData(
  caseId: string,
  db?: PrismaDb
): Promise<CaseReviewData | null> {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const caseRecord = await dbClient.case.findUnique({
      where: { id: caseId }
    });

    if (!caseRecord) {
      return null;
    }

    const primarySubject = await dbClient.caseSubject.findUnique({
      where: { id: caseRecord.primarySubjectId }
    });

    const policy = await dbClient.policy.findFirst({
      where: { version: caseRecord.policyVersion }
    });

    const [events, findingCount, leadCount, sourceCoverageCount, candidateCount] =
      await Promise.all([
        dbClient.caseEvent.findMany({
          where: { caseId },
          orderBy: { createdAt: "asc" }
        }),
        dbClient.finding.count({ where: { caseId } }),
        dbClient.lead.count({ where: { caseId } }),
        dbClient.sourceCoverage.count({ where: { caseId } }),
        dbClient.matchCandidate.count({ where: { caseId } })
      ]);

    const policyConfig = parsePolicyConfig(policy?.config);

    return {
      caseRecord: serializeCase(caseRecord),
      primarySubject: primarySubject
        ? serializeCaseSubject(primarySubject)
        : null,
      screeningProfile: buildScreeningProfileSummary({
        policyVersion: caseRecord.policyVersion,
        policyConfig
      }),
      workflowHeader: buildWorkflowHeader({
        status: caseRecord.status,
        currentPhase: (caseRecord.currentPhase as WorkflowPhase | null) ?? null,
        riskRating: caseRecord.finalRiskRating
      }),
      events: events.map(serializeCaseEvent),
      groupedResults: [
        {
          title: "Match candidates",
          description: "Potential sanctions and watchlist candidates.",
          count: candidateCount
        },
        {
          title: "Findings",
          description: "Confirmed issues, source gaps, and analyst notes.",
          count: findingCount
        },
        {
          title: "Leads",
          description: "Unverified but potentially relevant screening leads.",
          count: leadCount
        },
        {
          title: "Source coverage",
          description: "What the system checked and where gaps remain.",
          count: sourceCoverageCount
        }
      ]
    };
  });
}

export async function listCaseEvents(
  caseId: string,
  db?: PrismaDb
) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const events = await dbClient.caseEvent.findMany({
      where: { caseId },
      orderBy: { createdAt: "asc" }
    });

    return events.map(serializeCaseEvent);
  });
}

export async function getReviewSummary(
  caseId: string,
  db?: PrismaDb
) {
  const data = await getCaseReviewData(caseId, db);
  if (!data) {
    return null;
  }

  return {
    caseId,
    workflowHeader: data.workflowHeader,
    screeningProfile: data.screeningProfile,
    groupedResults: data.groupedResults
  };
}

function parsePolicyConfig(value: unknown): Record<string, unknown> {
  if (!value) {
    return {};
  }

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

export function createWorkerTransitionEvent(input: {
  caseId: string;
  transition: Parameters<typeof createWorkflowEvent>[0]["transition"];
}) {
  return createWorkflowEvent({
    id: randomUUID(),
    caseId: input.caseId,
    transition: input.transition,
    createdAt: new Date().toISOString()
  });
}

async function withDb<T>(
  db: PrismaDb | undefined,
  fn: (dbClient: PrismaDb) => Promise<T>
): Promise<T> {
  const dbClient = db ?? createPrismaClient();
  const shouldDisconnect = db === undefined;

  try {
    return await fn(dbClient);
  } finally {
    if (shouldDisconnect && "$disconnect" in dbClient) {
      await dbClient.$disconnect();
    }
  }
}
