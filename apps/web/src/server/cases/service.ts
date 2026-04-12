import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  appendCaseEvent,
  createCase,
  createCaseSubject,
  createFinding,
  createPrismaClient,
  createRiskDecision,
  createSourceCoverage,
  seedDefaults
} from "@aml-dd/db";
import {
  buildScreeningProfileSummary,
  buildWorkflowHeader,
  createWorkflowEvent,
  type ScreeningProfileSummary,
  type WorkflowPhase
} from "@aml-dd/workflow";
import { DEFAULT_POLICY_VERSION } from "@aml-dd/policy";

import type { PrismaDb } from "./serializers";
import {
  serializeCase,
  serializeCaseEvent,
  serializeCaseSubject,
  serializeFinding,
  serializeLead,
  serializeMatchCandidate,
  serializeRiskDecision,
  serializeSourceCoverage
} from "./serializers";

const createCaseInputSchema = z.object({
  name: z.string().min(2),
  entityType: z.enum(["person", "organization"]).default("organization"),
  jurisdiction: z.string().min(2).default("GB"),
  dateOfBirth: z.string().trim().optional().default(""),
  registrationNumber: z.string().trim().optional().default(""),
  website: z.string().trim().optional().default(""),
  mode: z.enum(["quick_screen", "enhanced_dd"]).default("quick_screen")
});

const findingDispositionInputSchema = z.object({
  action: z.enum(["confirm", "dismiss"]),
  reasonCode: z.string().trim().min(2),
  note: z.string().trim().min(5)
});

const analystReviewInputSchema = z.object({
  rating: z.enum(["low", "high", "critical", "incomplete"]),
  reasonCode: z.preprocess(
    (val) =>
      typeof val === "string" && val.trim() === ""
        ? "manual-review-complete"
        : val,
    z.string().trim().min(2)
  ),
  rationale: z.string().trim().min(5)
});

const leadVerificationOutcomeVerifySchema = z.enum([
  "confirmed_source",
  "useful_but_unverified"
]);

const leadVerificationOutcomeDismissSchema = z.enum([
  "not_relevant",
  "duplicate",
  "blocked",
  "error"
]);

const leadActionInputSchema = z.union([
  z.object({
    action: z.literal("verify"),
    verificationOutcome: leadVerificationOutcomeVerifySchema,
    note: z.string().trim().min(5)
  }),
  z.object({
    action: z.literal("dismiss"),
    verificationOutcome: leadVerificationOutcomeDismissSchema,
    note: z.string().trim().min(5)
  }),
  z.object({
    action: z.literal("convert"),
    targetType: z.literal("finding"),
    verificationOutcome: leadVerificationOutcomeVerifySchema,
    note: z.string().trim().min(5),
    category: z.enum([
      "sanctions",
      "watchlist",
      "ownership",
      "associated_party",
      "adverse_media",
      "corporate_event",
      "legal",
      "source_gap",
      "identity_ambiguity",
      "analyst_note"
    ]),
    evidenceTier: z.enum(["tier_1", "tier_2", "tier_3", "tier_4", "not_applicable"]),
    title: z.string().trim().min(1).optional(),
    summary: z.string().trim().min(1).optional()
  }),
  z.object({
    action: z.literal("convert"),
    targetType: z.literal("subject"),
    verificationOutcome: leadVerificationOutcomeVerifySchema,
    note: z.string().trim().min(5),
    role: z.enum([
      "linked_person",
      "linked_entity",
      "officer",
      "director",
      "shareholder",
      "ubo",
      "counterparty"
    ]),
    entityType: z.enum(["person", "organization", "unknown"]),
    displayName: z.string().trim().min(1),
    legalName: z.string().trim().optional(),
    jurisdiction: z.string().trim().optional(),
    registrationNumber: z.string().trim().optional(),
    website: z.string().trim().optional()
  }),
  z.object({
    action: z.literal("convert"),
    targetType: z.literal("source_coverage"),
    verificationOutcome: leadVerificationOutcomeVerifySchema,
    note: z.string().trim().min(5),
    sourceDefinitionId: z.string().trim().min(1),
    coverageState: z.enum([
      "not_applicable",
      "not_searched",
      "searched_no_result",
      "found_result",
      "blocked",
      "unavailable",
      "unsupported",
      "stale",
      "error"
    ]),
    requiredByPolicy: z.boolean().default(true),
    blocksFinalLowRisk: z.boolean().default(false)
  })
]);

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
  matchCandidates: ReturnType<typeof serializeMatchCandidate>[];
  findings: ReturnType<typeof serializeFinding>[];
  leads: ReturnType<typeof serializeLead>[];
  sourceCoverage: ReturnType<typeof serializeSourceCoverage>[];
  riskDecisions: ReturnType<typeof serializeRiskDecision>[];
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
      where: {
        isArchived: false
      },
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
      policyVersion: DEFAULT_POLICY_VERSION,
      primarySubjectId: subjectId,
      analystOverrideApplied: false,
      createdAt: now,
      updatedAt: now
    });

    const subject = await createCaseSubject(dbClient, {
      id: subjectId,
      caseId,
      role: "primary_subject",
      entityType: parsed.entityType,
      displayName: parsed.name,
      legalName: parsed.name,
      aliases: [],
      jurisdiction: parsed.jurisdiction,
      registrationNumber: parsed.registrationNumber || undefined,
      website: parsed.website || undefined,
      dateOfBirth: parsed.dateOfBirth || undefined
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

export async function archiveCase(caseId: string, db?: PrismaDb) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const current = await dbClient.case.findUnique({ where: { id: caseId } });
    if (!current) {
      throw new Error("Case not found");
    }

    const updated = await dbClient.case.update({
      where: { id: caseId },
      data: {
        isArchived: true,
        updatedAt: new Date()
      }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      eventType: "case_archived",
      summary: "Case archived by analyst",
      payload: {
        previousArchivedState: current.isArchived,
        nextArchivedState: true,
        statusAtArchive: current.status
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

    const [
      events,
      findings,
      leads,
      sourceCoverage,
      matchCandidates,
      riskDecisions
    ] =
      await Promise.all([
        dbClient.caseEvent.findMany({
          where: { caseId },
          orderBy: { createdAt: "asc" }
        }),
        dbClient.finding.findMany({
          where: { caseId },
          orderBy: [{ createdAt: "desc" }, { title: "asc" }]
        }),
        dbClient.lead.findMany({ where: { caseId } }),
        dbClient.sourceCoverage.findMany({
          where: { caseId },
          orderBy: [{ searchedAt: "desc" }, { sourceDefinitionId: "asc" }]
        }),
        dbClient.matchCandidate.findMany({
          where: { caseId },
          orderBy: [
            { assessedAt: "desc" },
            { sourceListId: "asc" },
            { sourceEntityId: "asc" }
          ]
        }),
        dbClient.riskDecision.findMany({
          where: { caseId },
          orderBy: { createdAt: "desc" }
        })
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
      matchCandidates: matchCandidates.map(serializeMatchCandidate),
      findings: findings.map(serializeFinding),
      leads: leads.map(serializeLead),
      sourceCoverage: sourceCoverage.map(serializeSourceCoverage),
      riskDecisions: riskDecisions.map(serializeRiskDecision),
      groupedResults: [
        {
          title: "Match candidates",
          description: "Potential sanctions and watchlist candidates.",
          count: matchCandidates.length
        },
        {
          title: "Findings",
          description: "Confirmed issues, source gaps, and analyst notes.",
          count: findings.length
        },
        {
          title: "Leads",
          description: "Unverified but potentially relevant screening leads.",
          count: leads.length
        },
        {
          title: "Source coverage",
          description: "What the system checked and where gaps remain.",
          count: sourceCoverage.length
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

export async function applyFindingDisposition(
  caseId: string,
  findingId: string,
  input: unknown,
  db?: PrismaDb
) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const parsed = findingDispositionInputSchema.parse(input);

    const finding = await dbClient.finding.findFirst({
      where: {
        id: findingId,
        caseId
      }
    });

    if (!finding) {
      throw new Error("Finding not found");
    }

    const now = new Date();
    const nextStatus =
      parsed.action === "confirm" ? "analyst_confirmed" : "analyst_dismissed";
    const updated = await dbClient.finding.update({
      where: { id: findingId },
      data: {
        status: nextStatus,
        dispositionByUserId: "user-analyst-1",
        dispositionAt: now,
        dispositionReasonCode: parsed.reasonCode,
        dispositionNote: parsed.note
      }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      actorId: "user-analyst-1",
      eventType: "finding_disposition_recorded",
      summary:
        parsed.action === "confirm"
          ? `Analyst confirmed finding: ${updated.title}`
          : `Analyst dismissed finding: ${updated.title}`,
      payload: {
        findingId,
        nextStatus,
        reasonCode: parsed.reasonCode,
        note: parsed.note
      },
      createdAt: now.toISOString()
    });

    return serializeFinding(updated);
  });
}

export async function applyLeadAction(
  caseId: string,
  leadId: string,
  input: unknown,
  db?: PrismaDb
) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const parsed = leadActionInputSchema.parse(input);

    const [lead, caseRecord] = await Promise.all([
      dbClient.lead.findFirst({
        where: {
          id: leadId,
          caseId
        }
      }),
      dbClient.case.findUnique({
        where: { id: caseId }
      })
    ]);

    if (!lead) {
      throw new Error("Lead not found");
    }
    if (!caseRecord) {
      throw new Error("Case not found");
    }

    const now = new Date();

    if (parsed.action === "verify") {
      const updated = await dbClient.lead.update({
        where: { id: leadId },
        data: {
          status: "verified",
          verificationOutcome: parsed.verificationOutcome
        }
      });

      await appendCaseEvent(dbClient, {
        id: randomUUID(),
        caseId,
        actorType: "analyst",
        actorId: "user-analyst-1",
        eventType: "lead_verified",
        summary: `Analyst verified lead: ${updated.title}`,
        payload: {
          leadId,
          verificationOutcome: parsed.verificationOutcome,
          note: parsed.note
        },
        createdAt: now.toISOString()
      });

      return {
        lead: serializeLead(updated),
        convertedRecord: null
      };
    }

    if (parsed.action === "dismiss") {
      const updated = await dbClient.lead.update({
        where: { id: leadId },
        data: {
          status: "dismissed",
          verificationOutcome: parsed.verificationOutcome
        }
      });

      await appendCaseEvent(dbClient, {
        id: randomUUID(),
        caseId,
        actorType: "analyst",
        actorId: "user-analyst-1",
        eventType: "lead_dismissed",
        summary: `Analyst dismissed lead: ${updated.title}`,
        payload: {
          leadId,
          verificationOutcome: parsed.verificationOutcome,
          note: parsed.note
        },
        createdAt: now.toISOString()
      });

      return {
        lead: serializeLead(updated),
        convertedRecord: null
      };
    }

    if (parsed.targetType === "finding") {
      const createdFinding = await createFinding(dbClient, {
        id: randomUUID(),
        caseId,
        subjectId: lead.subjectId ?? undefined,
        category: parsed.category,
        status:
          parsed.verificationOutcome === "confirmed_source"
            ? "analyst_confirmed"
            : "accepted_unverified",
        evidenceTier: parsed.evidenceTier,
        title: parsed.title || lead.title,
        summary: parsed.summary || lead.summary || lead.title,
        sourceRefs: lead.sourceRefs ? parseJsonArray(lead.sourceRefs) : [],
        artifactRefs: lead.artifactRefs ? parseJsonArray(lead.artifactRefs) : [],
        relatedMatchCandidateIds: [],
        relatedOwnershipEdgeIds: [],
        createdBy: "analyst",
        createdAt: now.toISOString()
      });

      const updatedLead = await dbClient.lead.update({
        where: { id: leadId },
        data: {
          status: "converted",
          verificationOutcome: parsed.verificationOutcome,
          convertedToType: "finding",
          convertedToId: createdFinding.id
        }
      });

      await appendCaseEvent(dbClient, {
        id: randomUUID(),
        caseId,
        actorType: "analyst",
        actorId: "user-analyst-1",
        eventType: "lead_converted",
        summary: `Analyst converted lead to finding: ${createdFinding.title}`,
        payload: {
          leadId,
          targetType: "finding",
          targetId: createdFinding.id,
          note: parsed.note
        },
        createdAt: now.toISOString()
      });

      return {
        lead: serializeLead(updatedLead),
        convertedRecord: {
          type: "finding",
          id: createdFinding.id
        }
      };
    }

    if (parsed.targetType === "subject") {
      const createdSubject = await createCaseSubject(dbClient, {
        id: randomUUID(),
        caseId,
        role: parsed.role,
        entityType: parsed.entityType,
        displayName: parsed.displayName,
        legalName: parsed.legalName || undefined,
        aliases: [],
        jurisdiction: parsed.jurisdiction || undefined,
        registrationNumber: parsed.registrationNumber || undefined,
        website: parsed.website || undefined
      });

      const updatedLead = await dbClient.lead.update({
        where: { id: leadId },
        data: {
          status: "converted",
          verificationOutcome: parsed.verificationOutcome,
          convertedToType: "subject",
          convertedToId: createdSubject.id
        }
      });

      await appendCaseEvent(dbClient, {
        id: randomUUID(),
        caseId,
        actorType: "analyst",
        actorId: "user-analyst-1",
        eventType: "lead_converted",
        summary: `Analyst converted lead to subject: ${createdSubject.displayName}`,
        payload: {
          leadId,
          targetType: "subject",
          targetId: createdSubject.id,
          note: parsed.note
        },
        createdAt: now.toISOString()
      });

      return {
        lead: serializeLead(updatedLead),
        convertedRecord: {
          type: "subject",
          id: createdSubject.id
        }
      };
    }

    const sourceDefinition = await dbClient.sourceDefinition.findUnique({
      where: { id: parsed.sourceDefinitionId }
    });
    if (!sourceDefinition) {
      throw new Error("Source definition not found");
    }

    const createdCoverage = await createSourceCoverage(dbClient, {
      id: randomUUID(),
      caseId,
      sourceDefinitionId: parsed.sourceDefinitionId,
      coverageState: parsed.coverageState,
      requiredByPolicy: parsed.requiredByPolicy,
      blocksFinalLowRisk: parsed.blocksFinalLowRisk,
      searchedAt: now.toISOString(),
      querySummary: lead.title,
      variantsUsed: [],
      artifactRefs: []
    });

    const updatedLead = await dbClient.lead.update({
      where: { id: leadId },
      data: {
        status: "converted",
        verificationOutcome: parsed.verificationOutcome,
        convertedToType: "source_coverage",
        convertedToId: createdCoverage.id
      }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      actorId: "user-analyst-1",
      eventType: "lead_converted",
      summary: `Analyst converted lead to source coverage: ${sourceDefinition.name}`,
      payload: {
        leadId,
        targetType: "source_coverage",
        targetId: createdCoverage.id,
        note: parsed.note
      },
      createdAt: now.toISOString()
    });

    return {
      lead: serializeLead(updatedLead),
      convertedRecord: {
        type: "source_coverage",
        id: createdCoverage.id
      }
    };
  });
}

export async function submitAnalystReviewDecision(
  caseId: string,
  input: unknown,
  db?: PrismaDb
) {
  return withDb(db, async (dbClient) => {
    await seedDefaults(dbClient);
    const parsed = analystReviewInputSchema.parse(input);

    const caseRecord = await dbClient.case.findUnique({
      where: { id: caseId }
    });
    if (!caseRecord) {
      throw new Error("Case not found");
    }

    const [findings, leads, suggestedDecision] = await Promise.all([
      dbClient.finding.findMany({
        where: { caseId },
        orderBy: { createdAt: "desc" }
      }),
      dbClient.lead.findMany({
        where: { caseId },
        orderBy: { discoveredAt: "desc" }
      }),
      dbClient.riskDecision.findFirst({
        where: {
          caseId,
          decisionType: "suggested_rating",
          createdBy: "rules"
        },
        orderBy: { createdAt: "desc" }
      })
    ]);

    const blockingLowRiskFindings = findings.filter(
      (finding) =>
        finding.category !== "analyst_note" &&
        finding.status !== "analyst_dismissed"
    );

    if (parsed.rating === "low" && blockingLowRiskFindings.length > 0) {
      throw new Error(
        "Low risk requires every material finding to be dismissed by an analyst."
      );
    }

    const unresolvedLeads = leads.filter((lead) => {
      if (lead.status === "dismissed" || lead.status === "converted") {
        return false;
      }

      if (lead.status === "verified" && lead.verificationOutcome === "confirmed_source") {
        return false;
      }

      return true;
    });

    if (parsed.rating === "low" && unresolvedLeads.length > 0) {
      throw new Error(
        "Low risk requires every material lead to be dismissed, converted, or fully verified."
      );
    }

    const now = new Date();
    const analystOverrideApplied = suggestedDecision
      ? suggestedDecision.rating !== parsed.rating
      : false;

    const decision = await createRiskDecision(dbClient, {
      id: randomUUID(),
      caseId,
      policyVersion: caseRecord.policyVersion,
      rating: parsed.rating,
      decisionType: "final_analyst_rating",
      ruleId: "analyst.review.final-rating",
      ruleInputs: {
        suggestedRating: suggestedDecision?.rating,
        analystOverrideApplied,
        reasonCode: parsed.reasonCode
      },
      output: {
        rating: parsed.rating
      },
      rationale: parsed.rationale,
      relatedFindingIds: findings.map((finding) => finding.id),
      relatedMatchCandidateIds: findings.flatMap((finding) =>
        parseJsonArray(finding.relatedMatchCandidateIds)
      ),
      relatedOwnershipEdgeIds: findings.flatMap((finding) =>
        parseJsonArray(finding.relatedOwnershipEdgeIds)
      ),
      relatedSourceCoverageIds: [],
      createdAt: now.toISOString(),
      createdBy: "analyst"
    });

    const updatedCase = await dbClient.case.update({
      where: { id: caseId },
      data: {
        status: "ready_for_final_review",
        finalRiskRating: parsed.rating,
        analystOverrideApplied,
        updatedAt: now
      }
    });

    await appendCaseEvent(dbClient, {
      id: randomUUID(),
      caseId,
      actorType: "analyst",
      actorId: "user-analyst-1",
      eventType: "analyst_review_completed",
      summary: `Analyst review recorded a ${parsed.rating} final rating.`,
      payload: {
        rating: parsed.rating,
        reasonCode: parsed.reasonCode,
        rationale: parsed.rationale,
        analystOverrideApplied
      },
      createdAt: now.toISOString()
    });

    return {
      caseRecord: serializeCase(updatedCase),
      riskDecision: decision
    };
  });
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
