import { randomUUID } from "node:crypto";

import {
  buildAgentStepTrace,
  evaluateExactOfficialSubjectUpgrade,
  evaluateOsintDepth,
  findRegistry,
  generateOsintLeadDrafts,
  planSearches,
  reasonAboutRisk,
  reasonAboutSanctionsCandidates,
  resolveEntity,
  type LeadDraft,
  type SearchPlan
} from "@aml-dd/agents";
import type { Lead } from "@aml-dd/contracts";
import {
  createTavilyClientFromEnv,
  getCompanyByNumber,
  getCompanyOfficers,
  getCompanyPSC,
  getSourceProfile,
  type TavilyResearchResponse,
  type TavilySearchResult
} from "@aml-dd/connectors";
import {
  appendCaseEvent,
  createFinding,
  createLead as persistLead,
  createMatchCandidate,
  createOwnershipEdge,
  createRiskDecision,
  createSourceCoverage,
  getCaseSubjectById,
  type prisma
} from "@aml-dd/db";
import { executeDeepInvestigation } from "./investigation-executor";
import type { CaseSubject, MatchCandidate, SourceCoverage } from "@aml-dd/contracts";
import {
  assessSanctionsCandidate,
  buildIdentityVariants,
  loadOpenSanctionsSnapshot,
  retrieveSanctionsCandidates,
  summarizeSnapshotVersions,
  type CandidateAssessment,
  type OpenSanctionsSnapshot
} from "@aml-dd/matching";
import {
  evaluateAvailableDataRisk,
  getPolicyConfig,
  resolveActiveSources,
  resolveScreeningScope,
  type ScreeningPolicyConfig
} from "@aml-dd/policy";

type WorkerDb = typeof prisma;
type CandidateEntry = {
  candidate: Awaited<ReturnType<typeof retrieveSanctionsCandidates>>[number];
  assessment: CandidateAssessment;
};
type FindingInput = Parameters<typeof createFinding>[1];
type IdentityPreparationPayload = {
  baseVariants: string[];
  mergedVariants: string[];
  searchPlan: SearchPlan;
  timeWindowYears: number;
};

const FINDING_SEVERITY: Record<MatchCandidate["matchState"], number> = {
  confirmed_hit: 4,
  possible_hit: 3,
  inconclusive: 2,
  no_hit: 1
};

export async function executeCasePhase(
  db: WorkerDb,
  caseRecord: {
    id: string;
    currentPhase: string | null;
    primarySubjectId: string;
    policyVersion: string;
  }
) {
  const subject = await getCaseSubjectById(db, caseRecord.primarySubjectId);
  if (!subject) {
    throw new Error(`Primary subject ${caseRecord.primarySubjectId} was not found.`);
  }
  const policyScope = await loadPolicyScope(db, caseRecord.policyVersion);

  switch (caseRecord.currentPhase) {
    case "identity_variant_preparation":
      return executeIdentityVariantPreparation(db, caseRecord.id, subject);
    case "core_sanctions_screening":
      return executeCoreSanctionsScreening(db, caseRecord, subject, policyScope);
    case "registry_ownership_pass":
      return executeRegistryOwnershipPass(db, caseRecord, subject, policyScope);
    case "osint_enrichment":
      return executeOsintEnrichment(db, caseRecord.id, subject);
    case "risk_rule_evaluation":
      return executeRiskRuleEvaluation(
        db,
        caseRecord.id,
        caseRecord.policyVersion,
        policyScope
      );
    case "deep_investigation":
      return executeDeepInvestigation(db, caseRecord.id, subject);
    default:
      return;
  }
}

async function executeIdentityVariantPreparation(
  db: WorkerDb,
  caseId: string,
  subject: CaseSubject
) {
  const baseVariants = buildIdentityVariants(subject);
  const searchPlan = await planSearches(buildSearchPlannerInput(subject));
  const mergedVariantLabels = uniqueStrings([
    ...baseVariants.map((variant) => variant.label),
    ...searchPlan.extraSearchVariants
  ]);
  const now = new Date().toISOString();

  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId,
    actorType: "rules",
    eventType: "identity_variants_prepared",
    summary: `Prepared ${mergedVariantLabels.length} screening variant${mergedVariantLabels.length === 1 ? "" : "s"} and search queries for ${subject.displayName}.`,
    payload: {
      subjectId: subject.id,
      baseVariants: baseVariants.map((variant) => variant.label),
      mergedVariants: mergedVariantLabels,
      timeWindowYears: 10,
      searchPlan,
      ...buildAgentStepTrace({
        step: "identity_search_planning",
        lane: "fast",
        summary: "Search planner generated structured query packs from the raw subject input.",
        counts: {
          baseVariantCount: baseVariants.length,
          mergedVariantCount: mergedVariantLabels.length
        }
      })
    },
    createdAt: now
  });
}

async function executeCoreSanctionsScreening(
  db: WorkerDb,
  caseRecord: {
    id: string;
    primarySubjectId: string;
  },
  subject: CaseSubject,
  policyScope: ScreeningPolicyConfig
) {
  const now = new Date().toISOString();
  const identityPreparation = await getLatestIdentityPreparationPayload(
    db,
    caseRecord.id
  );
  const variants = buildMergedVariants(
    subject,
    identityPreparation?.mergedVariants ?? []
  );
  const activeSources = resolveActiveSources(policyScope);

  await db.matchCandidate.deleteMany({
    where: { caseId: caseRecord.id }
  });
  await db.finding.deleteMany({
    where: {
      caseId: caseRecord.id,
      createdBy: "system",
      category: {
        in: ["sanctions", "identity_ambiguity", "source_gap"]
      }
    }
  });
  await db.sourceCoverage.deleteMany({
    where: { caseId: caseRecord.id }
  });
  await db.riskDecision.deleteMany({
    where: {
      caseId: caseRecord.id,
      createdBy: "rules"
    }
  });

  const snapshots: OpenSanctionsSnapshot[] = [];
  const createdCandidates: MatchCandidate[] = [];
  const createdFindings: Array<{ id: string }> = [];
  const coverageRows: SourceCoverage[] = [];
  const snapshotIds: string[] = [];

  for (const source of activeSources) {
    try {
      const snapshot = await loadOpenSanctionsSnapshot(source);
      snapshots.push(snapshot);

      const snapshotId = await upsertSourceSnapshot(db, snapshot);
      snapshotIds.push(snapshotId);

      const retrieved = await retrieveSanctionsCandidates(db, snapshot, subject, variants);
      const bestCandidates: CandidateEntry[] = retrieved
        .map((candidate) => ({
          candidate,
          assessment: assessSanctionsCandidate({ subject, candidate })
        }))
        .filter((entry) => entry.assessment.matchState !== "no_hit")
        .sort((left, right) => {
          const severityDiff =
            getFindingSeverity(right.assessment.matchState) -
            getFindingSeverity(left.assessment.matchState);

          if (severityDiff !== 0) {
            return severityDiff;
          }

          return (
            (right.assessment.scores.overall ?? 0) -
            (left.assessment.scores.overall ?? 0)
          );
        });

      const selected = dedupeCandidates(bestCandidates).slice(0, 8);

      for (const entry of selected) {
        const created = await createMatchCandidate(db, {
          id: randomUUID(),
          caseId: caseRecord.id,
          subjectId: subject.id,
          sourceListId: source.id,
          sourceSnapshotId: snapshotId,
          sourceEntityId: entry.candidate.entity.sourceEntityId,
          queryVariant: entry.candidate.variant.label,
          matchState: entry.assessment.matchState,
          reasoningLevel: entry.assessment.reasoningLevel,
          scores: entry.assessment.scores,
          matchedFields: entry.assessment.matchedFields,
          conflictingFields: entry.assessment.conflictingFields,
          missingFields: entry.assessment.missingFields,
          assessmentSummary: entry.assessment.assessmentSummary,
          recommendedAction: entry.assessment.recommendedAction,
          assessedBy: "rules",
          assessedAt: now
        });
        createdCandidates.push(created);

        const finding = await createFinding(db, buildFindingFromCandidate({
          caseId: caseRecord.id,
          subjectId: subject.id,
          createdAt: now,
          candidate: created
        }));
        createdFindings.push({ id: finding.id });
      }

      const coverage = await createSourceCoverage(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        sourceDefinitionId: source.id,
        sourceSnapshotId: snapshotId,
        coverageState: selected.length > 0 ? "found_result" : "searched_no_result",
        requiredByPolicy: true,
        blocksFinalLowRisk: true,
        searchedAt: now,
        querySummary: variants.map((variant) => variant.label).join(" | "),
        variantsUsed: variants.map((variant) => variant.label),
        artifactRefs: [snapshot.manifestPath]
      });
      coverageRows.push(coverage);
    } catch (error) {
      const coverage = await createSourceCoverage(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        sourceDefinitionId: source.id,
        coverageState: "error",
        requiredByPolicy: true,
        blocksFinalLowRisk: true,
        searchedAt: now,
        querySummary: variants.map((variant) => variant.label).join(" | "),
        variantsUsed: variants.map((variant) => variant.label),
        errorCode: "source_snapshot_error",
        errorSummary: error instanceof Error ? error.message : "Unknown screening error",
        artifactRefs: []
      });
      coverageRows.push(coverage);

      const finding = await createFinding(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        subjectId: subject.id,
        category: "source_gap",
        status: "system_generated",
        evidenceTier: "not_applicable",
        title: `${source.name} coverage failed`,
        summary:
          error instanceof Error
            ? error.message
            : "The source could not be loaded during screening.",
        sourceRefs: [source.id],
        artifactRefs: [],
        relatedMatchCandidateIds: [],
        relatedOwnershipEdgeIds: [],
        createdBy: "system",
        createdAt: now
      });
      createdFindings.push({ id: finding.id });
    }
  }

  await db.case.update({
    where: { id: caseRecord.id },
    data: {
      sourceSnapshotSetId:
        snapshotIds.length > 0 ? snapshotIds.sort().join("|") : null,
      updatedAt: new Date(now)
    }
  });

  // Agent pass: re-evaluate ambiguous candidates with reasoning
  const ambiguousCandidates = createdCandidates.filter(
    (c) => c.matchState === "possible_hit" || c.matchState === "inconclusive"
  );
  if (ambiguousCandidates.length > 0) {
    try {
      const reasoning = await reasonAboutSanctionsCandidates({
        subjectName: subject.displayName,
        subjectLegalName: subject.legalName ?? undefined,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction ?? undefined,
        registrationNumber: subject.registrationNumber ?? undefined,
        dateOfBirth: subject.dateOfBirth ?? undefined,
        candidates: ambiguousCandidates.map((c) => ({
          candidateId: c.id,
          matchState: c.matchState as "possible_hit" | "inconclusive",
          sourceListId: c.sourceListId,
          sourceEntityId: c.sourceEntityId,
          queryVariant: c.queryVariant,
          scores: (c.scores as Record<string, number>) ?? {},
          matchedFields: Array.isArray(c.matchedFields) ? (c.matchedFields as string[]) : [],
          conflictingFields: Array.isArray(c.conflictingFields) ? (c.conflictingFields as string[]) : [],
          missingFields: Array.isArray(c.missingFields) ? (c.missingFields as string[]) : [],
          assessmentSummary: c.assessmentSummary
        }))
      });

      const ambiguousIds = new Set(ambiguousCandidates.map((c) => c.id));

      for (const revised of reasoning.revisedCandidates) {
        if (!ambiguousIds.has(revised.candidateId)) {
          continue;
        }
        const prior = ambiguousCandidates.find((c) => c.id === revised.candidateId)?.matchState;
        if (revised.revisedMatchState === prior) {
          continue;
        }
        await db.matchCandidate.updateMany({
          where: { id: revised.candidateId, caseId: caseRecord.id },
          data: {
            matchState: revised.revisedMatchState,
            assessmentSummary: `[Agent revised] ${revised.rationale}`
          }
        });
      }
      await appendCaseEvent(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        actorType: "agent",
        eventType: "sanctions_reasoning_completed",
        summary: `Sanctions reasoning re-evaluated ${reasoning.revisedCandidates.length} ambiguous candidate${reasoning.revisedCandidates.length === 1 ? "" : "s"}.`,
        payload: {
          ambiguousCandidateCount: ambiguousCandidates.length,
          revisedCandidateCount: reasoning.revisedCandidates.length,
          ...buildAgentStepTrace({
            step: "sanctions_reasoning",
            lane: "reasoning",
            summary: "Reasoning model re-evaluated ambiguous sanctions candidates.",
            counts: {
              ambiguousCandidateCount: ambiguousCandidates.length,
              revisedCandidateCount: reasoning.revisedCandidates.length
            }
          })
        },
        createdAt: now
      });
    } catch (error) {
      await appendCaseEvent(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        actorType: "agent",
        eventType: "sanctions_reasoning_failed",
        summary:
          error instanceof Error
            ? error.message
            : "Sanctions reasoning failed unexpectedly.",
        payload: {
          ...buildAgentStepTrace({
            step: "sanctions_reasoning",
            lane: "reasoning",
            summary: "Reasoning model attempt failed during sanctions re-evaluation.",
            counts: {
              ambiguousCandidateCount: ambiguousCandidates.length
            }
          })
        },
        createdAt: now
      });
    }
  }

  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId: caseRecord.id,
    actorType: "rules",
    eventType: "core_sanctions_screened",
    summary: `OFAC screening finished across ${coverageRows.length} active source${coverageRows.length === 1 ? "" : "s"} with ${createdCandidates.length} candidate${createdCandidates.length === 1 ? "" : "s"}.`,
    payload: {
      scopeLabel: policyScope.scopeLabel,
      variants: variants.map((variant) => variant.label),
      searchPlan: identityPreparation?.searchPlan,
      sources: summarizeSnapshotVersions(snapshots),
      coverageStates: coverageRows.map((coverage) => ({
        sourceDefinitionId: coverage.sourceDefinitionId,
        coverageState: coverage.coverageState
      })),
      candidateCount: createdCandidates.length,
      findingCount: createdFindings.length
    },
    createdAt: now
  });
}

async function executeRegistryOwnershipPass(
  db: WorkerDb,
  caseRecord: { id: string; policyVersion: string },
  subject: CaseSubject,
  policyScope: ScreeningPolicyConfig
) {
  const caseId = caseRecord.id;
  const now = new Date().toISOString();

  // 1. Companies House structured lookup — runs independently of Tavily
  await executeCHLinkedPartyResolution(db, caseId, subject, policyScope, now);

  // 2. Tavily-based entity resolution (agent heuristic enrichment)
  const identityPreparation = await getLatestIdentityPreparationPayload(db, caseId);

  if (!identityPreparation) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "registry_resolution_skipped",
      summary: "Registry discovery skipped because no identity preparation payload was available.",
      payload: {},
      createdAt: now
    });
    return;
  }

  let tavilyClient: ReturnType<typeof createTavilyClientFromEnv> | null = null;
  try {
    tavilyClient = createTavilyClientFromEnv();
  } catch {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "registry_resolution_provider_unavailable",
      summary: "Registry discovery skipped because Tavily is not configured.",
      payload: {
        provider: "tavily"
      },
      createdAt: now
    });
    return;
  }

  try {
    const searchResults = await runTavilySearchQueries(
      tavilyClient,
      uniqueStrings([
        ...identityPreparation.searchPlan.exactEntityQueries.slice(0, 3),
        ...identityPreparation.searchPlan.officialRegistryQueries.slice(0, 3)
      ]),
      {
        maxResults: 5,
        topic: "general"
      }
    );

    const entityResolution = await resolveEntity({
      subjectName: subject.displayName,
      legalName: subject.legalName,
      entityType:
        subject.entityType === "person" ? "person" : "organization",
      jurisdiction: subject.jurisdiction,
      registrationNumber: subject.registrationNumber,
      website: subject.website,
      searchResults
    });

    const registryDiscovery = await findRegistry({
      jurisdiction: entityResolution.incorporationJurisdiction ?? subject.jurisdiction,
      exactEntityQueries: identityPreparation.searchPlan.exactEntityQueries,
      officialRegistryQueries: identityPreparation.searchPlan.officialRegistryQueries,
      searchResults
    });

    const upgradeDecision = evaluateExactOfficialSubjectUpgrade({
      subject,
      entityResolution,
      registryDiscovery
    });

    if (upgradeDecision.shouldUpgrade) {
      await db.caseSubject.update({
        where: { id: subject.id },
        data: {
          displayName: upgradeDecision.legalName ?? subject.displayName,
          legalName: upgradeDecision.legalName ?? subject.legalName ?? subject.displayName,
          entityType: upgradeDecision.entityType ?? subject.entityType,
          jurisdiction: upgradeDecision.jurisdiction ?? subject.jurisdiction ?? null,
          registrationNumber:
            upgradeDecision.registrationNumber ?? subject.registrationNumber ?? null,
          website: upgradeDecision.website ?? subject.website ?? null,
          updatedAt: new Date(now)
        }
      });

      await persistLead(db, buildLead({
        caseId,
        subjectId: subject.id,
        createdAt: now,
        leadType: "official_registry",
        title: `Verified registry source for ${upgradeDecision.legalName ?? subject.displayName}`,
        summary: upgradeDecision.reason,
        url: upgradeDecision.sourceUrl ?? registryDiscovery.officialRegistryUrl ?? "",
        sourceDomain:
          upgradeDecision.sourceDomain ??
          safeSourceDomain(registryDiscovery.officialRegistryUrl ?? ""),
        jurisdictionHint: upgradeDecision.jurisdiction ?? subject.jurisdiction,
        discoveredBy: "agent",
        status: "verified",
        verificationOutcome: "confirmed_source"
      }));

      await appendCaseEvent(db, {
        id: randomUUID(),
        caseId,
        actorType: "agent",
        eventType: "registry_subject_enriched",
        summary: `Registry discovery enriched the primary subject to ${upgradeDecision.legalName ?? subject.displayName}.`,
        payload: {
          sourceUrl: upgradeDecision.sourceUrl,
          reason: upgradeDecision.reason,
          ...buildAgentStepTrace({
            step: "registry_entity_resolution",
            lane: "fast",
            summary: "Entity resolution and registry discovery enriched the primary subject.",
            counts: {
              winningCandidateCount:
                entityResolution.winningCandidates.length +
                registryDiscovery.winningCandidates.length
            }
          })
        },
        createdAt: now
      });

      return;
    }

    const leads: Lead[] = [];
    if (entityResolution.winningCandidates.length > 0 || entityResolution.additionalCandidates.length > 0) {
      leads.push(
        buildLead({
          caseId,
          subjectId: subject.id,
          createdAt: now,
          leadType: "identity_disambiguation",
          title: `Entity resolution needs review for ${subject.displayName}`,
          summary: upgradeDecision.reason,
          url:
            entityResolution.supportingSourceUrls[0] ??
            registryDiscovery.supportingSourceUrls[0] ??
            "about:blank",
          sourceDomain: safeSourceDomain(
            entityResolution.supportingSourceUrls[0] ??
              registryDiscovery.supportingSourceUrls[0] ??
              "about:blank"
          ),
          jurisdictionHint:
            entityResolution.incorporationJurisdiction ?? subject.jurisdiction,
          discoveredBy: "agent",
          status: "needs_follow_up",
          verificationOutcome: "useful_but_unverified"
        })
      );
    }

    if (registryDiscovery.officialRegistryUrl) {
      leads.push(
        buildLead({
          caseId,
          subjectId: subject.id,
          createdAt: now,
          leadType: "official_registry",
          title: `Registry source candidate for ${subject.displayName}`,
          summary:
            registryDiscovery.winningCandidates[0]?.rationale ??
            "Potential official registry source identified.",
          url: registryDiscovery.officialRegistryUrl,
          sourceDomain: safeSourceDomain(registryDiscovery.officialRegistryUrl),
          jurisdictionHint:
            registryDiscovery.incorporationJurisdiction ?? subject.jurisdiction,
          discoveredBy: "agent",
          status: "needs_follow_up",
          verificationOutcome: "useful_but_unverified"
        })
      );
    }

    for (const lead of dedupeLeadsByUrl(leads)) {
      await persistLead(db, lead);
    }

    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "registry_resolution_needs_follow_up",
      summary: `Registry discovery generated ${leads.length} reviewable lead${leads.length === 1 ? "" : "s"} for ${subject.displayName}.`,
      payload: {
        leadCount: leads.length,
        reason: upgradeDecision.reason,
        ...buildAgentStepTrace({
          step: "registry_entity_resolution",
          lane: "fast",
          summary: "Entity resolution and registry discovery produced analyst leads.",
          counts: {
            leadCount: leads.length,
            winningCandidateCount:
              entityResolution.winningCandidates.length +
              registryDiscovery.winningCandidates.length
          }
        })
      },
      createdAt: now
    });
  } catch (error) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "registry_resolution_failed",
      summary:
        error instanceof Error
          ? error.message
          : "Registry discovery failed unexpectedly.",
      payload: {
        error: error instanceof Error ? error.message : "Unknown registry error",
        ...buildAgentStepTrace({
          step: "registry_entity_resolution",
          lane: "fast",
          summary: "Registry/entity-resolution agent flow failed.",
          counts: {
            leadCount: 0
          }
        })
      },
      createdAt: now
    });
  }
}

async function executeOsintEnrichment(
  db: WorkerDb,
  caseId: string,
  subject: CaseSubject
) {
  const now = new Date().toISOString();
  const identityPreparation = await getLatestIdentityPreparationPayload(db, caseId);

  if (!identityPreparation) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "osint_enrichment_skipped",
      summary: "OSINT enrichment skipped because no identity preparation payload was available.",
      payload: {},
      createdAt: now
    });
    return;
  }

  let tavilyClient: ReturnType<typeof createTavilyClientFromEnv> | null = null;
  try {
    tavilyClient = createTavilyClientFromEnv();
  } catch {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "osint_provider_unavailable",
      summary: "OSINT enrichment skipped because Tavily is not configured.",
      payload: {
        provider: "tavily"
      },
      createdAt: now
    });
    return;
  }

  try {
    await db.lead.deleteMany({
      where: {
        caseId,
        discoveredBy: {
          in: ["tavily_search", "tavily_research", "agent"]
        }
      }
    });

    const searchQueries = uniqueStrings([
      ...identityPreparation.searchPlan.negativeNewsQueries.slice(0, 3),
      ...identityPreparation.searchPlan.officialRegistryQueries.slice(0, 1),
      ...identityPreparation.searchPlan.keyPersonQueries.slice(0, 2),
      ...identityPreparation.searchPlan.relatedPartyQueries.slice(0, 2)
    ]);
    const searchResults = await runTavilySearchQueries(tavilyClient, searchQueries, {
      maxResults: 5,
      topic: "general"
    });

    let researchResult: TavilyResearchResponse | undefined;

    // Agent decides depth: replace heuristic containsNegativeSignal check
    const depthDecision = await evaluateOsintDepth({
      subjectName: subject.displayName,
      entityType: subject.entityType,
      jurisdiction: subject.jurisdiction ?? undefined,
      initialSearchResults: searchResults.map((r) => ({
        title: r.title,
        url: r.url,
        content: r.content,
        score: r.score
      }))
    }).catch(() => ({ runDeepResearch: containsNegativeSignal(searchResults), additionalQueries: [], depthRationale: "fallback" }));

    if (depthDecision.runDeepResearch) {
      const researchQuery =
        identityPreparation.searchPlan.negativeNewsQueries[0] ??
        `${subject.displayName} sanctions fraud investigation`;
      console.info("[tavily] deep research requested", {
        caseId,
        subject: subject.displayName,
        query: researchQuery,
        depthRationale: depthDecision.depthRationale,
        additionalQueries: depthDecision.additionalQueries
      });
      try {
        researchResult = await tavilyClient.research({
          input: researchQuery,
          model: "mini"
        });
      } catch (error) {
        console.error("[tavily] deep research failed", {
          caseId,
          subject: subject.displayName,
          query: researchQuery,
          error: error instanceof Error ? error.message : "Unknown Tavily error"
        });
        await appendCaseEvent(db, {
          id: randomUUID(),
          caseId,
          actorType: "agent",
          eventType: "osint_research_failed",
          summary:
            error instanceof Error
              ? error.message
              : "Tavily research failed during OSINT enrichment.",
          payload: { query: researchQuery },
          createdAt: now
        });
      }
    }

    const leadDrafts = await generateOsintLeadDrafts({
      jurisdiction: subject.jurisdiction,
      searchResults,
      researchResult
    });

    const persisted: Lead[] = [];
    for (const draft of dedupeLeadDrafts(leadDrafts)) {
      persisted.push(
        await persistLead(
          db,
          buildLead({
            caseId,
            subjectId: subject.id,
            createdAt: now,
            ...draft,
            status: "new",
            verificationOutcome: undefined
          })
        )
      );
    }

    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "osint_leads_generated",
      summary: `OSINT enrichment generated ${persisted.length} lead${persisted.length === 1 ? "" : "s"} for ${subject.displayName}.`,
      payload: {
        leadCount: persisted.length,
        leadTypes: persisted.map((lead) => lead.leadType),
        searchResults,
        depthDecision,
        ...buildAgentStepTrace({
          step: "osint_depth_and_leads",
          lane: "fast",
          summary: "OSINT depth agent decided search depth and lead generation normalized the results.",
          counts: {
            initialSearchResultCount: searchResults.length,
            leadCount: persisted.length,
            deepResearch: depthDecision.runDeepResearch,
            additionalQueryCount: depthDecision.additionalQueries.length
          }
        })
      },
      createdAt: now
    });
  } catch (error) {
    await appendCaseEvent(db, {
      id: randomUUID(),
      caseId,
      actorType: "agent",
      eventType: "osint_enrichment_failed",
      summary:
        error instanceof Error
          ? error.message
          : "OSINT enrichment failed unexpectedly.",
      payload: {
        error: error instanceof Error ? error.message : "Unknown OSINT error",
        ...buildAgentStepTrace({
          step: "osint_depth_and_leads",
          lane: "fast",
          summary: "OSINT depth/lead generation failed.",
          counts: {
            deepResearch: false
          }
        })
      },
      createdAt: now
    });
  }
}

async function executeRiskRuleEvaluation(
  db: WorkerDb,
  caseId: string,
  policyVersion: string,
  policyScope: ScreeningPolicyConfig
) {
  const now = new Date().toISOString();
  const [candidates, coverageRows, findings] = await Promise.all([
    db.matchCandidate.findMany({
      where: { caseId },
      orderBy: { assessedAt: "desc" }
    }),
    db.sourceCoverage.findMany({
      where: { caseId },
      orderBy: { searchedAt: "desc" }
    }),
    db.finding.findMany({
      where: { caseId },
      orderBy: { createdAt: "desc" }
    })
  ]);

  const candidateIds = candidates.map((candidate) => candidate.id);
  const findingIds = findings.map((finding) => finding.id);
  const coverageIds = coverageRows.map((coverage) => coverage.id);

  // Deterministic policy evaluation
  const riskDecision = evaluateAvailableDataRisk({
    policyConfig: policyScope,
    candidates,
    coverageRows
  });

  // Fetch additional context for agent reasoning
  const [leads, ownershipEdges, subject] = await Promise.all([
    db.lead.findMany({ where: { caseId }, select: { leadType: true, status: true, title: true, relevanceScore: true } }),
    db.ownershipEdge.findMany({ where: { caseId }, select: { id: true } }),
    db.caseSubject.findFirst({ where: { caseId }, select: { displayName: true, entityType: true, jurisdiction: true } })
  ]);

  // Agent reasoning pass — produces a richer rationale alongside deterministic rating
  let agentRating = riskDecision.rating;
  let agentRationale = riskDecision.rationale;
  let usedRiskAgent = false;
  try {
    const agentDecision = await reasonAboutRisk({
      subjectName: subject?.displayName ?? "Unknown",
      entityType: subject?.entityType ?? "organization",
      jurisdiction: subject?.jurisdiction ?? undefined,
      candidates: candidates.map((c) => ({
        sourceListId: c.sourceListId,
        matchState: c.matchState,
        reasoningLevel: c.reasoningLevel,
        assessmentSummary: c.assessmentSummary
      })),
      findings: findings.map((f) => ({
        category: f.category,
        status: f.status,
        title: f.title,
        evidenceTier: f.evidenceTier
      })),
      leads: leads.map((l) => ({
        leadType: l.leadType,
        status: l.status,
        title: l.title,
        relevanceScore: l.relevanceScore
      })),
      sourceCoverage: coverageRows.map((s) => ({
        sourceDefinitionId: s.sourceDefinitionId,
        coverageState: s.coverageState,
        requiredByPolicy: s.requiredByPolicy
      })),
      ownershipEdgeCount: ownershipEdges.length
    });
    agentRating = agentDecision.rating;
    agentRationale = agentDecision.rationale;
    usedRiskAgent = true;

    await createRiskDecision(db, {
      id: randomUUID(),
      caseId,
      policyVersion,
      rating: agentDecision.rating,
      decisionType: "suggested_rating",
      ruleId: "agent_risk_reasoning",
      ruleInputs: { candidateCount: candidates.length, leadCount: leads.length, ownershipEdgeCount: ownershipEdges.length },
      output: {
        rating: agentDecision.rating,
        blockingFactors: agentDecision.blockingFactors,
        mitigatingFactors: agentDecision.mitigatingFactors,
        recommendedAction: agentDecision.recommendedAction
      },
      rationale: agentDecision.rationale,
      relatedFindingIds: findingIds,
      relatedMatchCandidateIds: candidateIds,
      relatedOwnershipEdgeIds: [],
      relatedSourceCoverageIds: coverageIds,
      createdAt: now,
      createdBy: "rules"
    });
  } catch {
    // Non-fatal — fall back to deterministic rating
  }

  await db.case.update({
    where: { id: caseId },
    data: {
      finalRiskRating: agentRating,
      updatedAt: new Date(now)
    }
  });

  await createRiskDecision(db, {
    id: randomUUID(),
    caseId,
    policyVersion,
    rating: riskDecision.rating,
    decisionType: "suggested_rating",
    ruleId: riskDecision.ruleId,
    ruleInputs: {
      scopeLabel: policyScope.scopeLabel,
      activeSourceIds: policyScope.activeSourceIds,
      candidateCount: candidates.length,
      coverageStates: coverageRows.map((coverage) => ({
        sourceDefinitionId: coverage.sourceDefinitionId,
        coverageState: coverage.coverageState
      }))
    },
    output: { rating: riskDecision.rating },
    rationale: riskDecision.rationale,
    relatedFindingIds: findingIds,
    relatedMatchCandidateIds: candidateIds,
    relatedOwnershipEdgeIds: [],
    relatedSourceCoverageIds: coverageIds,
    createdAt: now,
    createdBy: "rules"
  });

  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId,
    actorType: "agent",
    eventType: "risk_evaluated",
    summary: `Risk evaluation complete: ${agentRating} (policy: ${riskDecision.rating}). ${agentRationale.slice(0, 120)}`,
    payload: {
      policyRating: riskDecision.rating,
      agentRating,
      rationale: agentRationale,
      scopeLabel: policyScope.scopeLabel,
      candidateCount: candidates.length,
      coverageCount: coverageRows.length,
      ...buildAgentStepTrace({
        step: "risk_reasoning",
        lane: "reasoning",
        summary: usedRiskAgent
          ? "Reasoning model synthesized the final suggested risk outcome."
          : "Risk evaluation fell back to the deterministic policy outcome.",
        counts: {
          candidateCount: candidates.length,
          leadCount: leads.length,
          coverageCount: coverageRows.length,
          ownershipEdgeCount: ownershipEdges.length,
          usedRiskAgent
        }
      })
    },
    createdAt: now
  });
}

async function upsertSourceSnapshot(
  db: WorkerDb,
  snapshot: OpenSanctionsSnapshot
) {
  const id = `${snapshot.source.id}:${snapshot.version}`;
  const metadata = {
    dataset: snapshot.source.datasetKey,
    version: snapshot.version,
    updatedAt: snapshot.updatedAt,
    lastChange: snapshot.lastChange,
    resources: snapshot.resources.map((resource) => ({
      name: resource.name,
      checksum: resource.checksum,
      size: resource.size,
      url: resource.url
    })),
    snapshotDir: snapshot.snapshotDir
  };

  await db.sourceSnapshot.upsert({
    where: { id },
    update: {
      fetchedAt: snapshot.updatedAt ? new Date(snapshot.updatedAt) : new Date(),
      versionLabel: snapshot.version,
      contentHash: snapshot.contentHash,
      parserVersion: "ofac-targets-v1",
      status: "available",
      artifactRef: snapshot.manifestPath,
      metadata
    },
    create: {
      id,
      sourceDefinitionId: snapshot.source.id,
      fetchedAt: snapshot.updatedAt ? new Date(snapshot.updatedAt) : new Date(),
      versionLabel: snapshot.version,
      contentHash: snapshot.contentHash,
      parserVersion: "ofac-targets-v1",
      status: "available",
      artifactRef: snapshot.manifestPath,
      metadata
    }
  });

  return id;
}

function dedupeCandidates(
  candidates: CandidateEntry[]
) {
  const byEntity = new Map<string, CandidateEntry>();

  for (const entry of candidates) {
    const current = byEntity.get(entry.candidate.entity.sourceEntityId);
    if (!current) {
      byEntity.set(entry.candidate.entity.sourceEntityId, entry);
      continue;
    }

    const severityDiff =
      getFindingSeverity(entry.assessment.matchState) -
      getFindingSeverity(current.assessment.matchState);

    if (
      severityDiff > 0 ||
      (severityDiff === 0 &&
        (entry.assessment.scores.overall ?? 0) >
          (current.assessment.scores.overall ?? 0))
    ) {
      byEntity.set(entry.candidate.entity.sourceEntityId, entry);
    }
  }

  return [...byEntity.values()];
}

function buildFindingFromCandidate(input: {
  caseId: string;
  subjectId: string;
  createdAt: string;
  candidate: MatchCandidate;
}): FindingInput {
  const source = getSourceProfile(input.candidate.sourceListId);
  const isConfirmed = input.candidate.matchState === "confirmed_hit";

  return {
    id: randomUUID(),
    caseId: input.caseId,
    subjectId: input.subjectId,
    category: isConfirmed ? "sanctions" : "identity_ambiguity",
    status: "system_generated" as const,
    evidenceTier: isConfirmed ? "tier_1" : "tier_2",
    title: isConfirmed
      ? `${source?.name ?? input.candidate.sourceListId} hit`
      : `${source?.name ?? input.candidate.sourceListId} candidate needs review`,
    summary: input.candidate.assessmentSummary,
    sourceRefs: [input.candidate.sourceListId],
    artifactRefs: [],
    relatedMatchCandidateIds: [input.candidate.id],
    relatedOwnershipEdgeIds: [],
    createdBy: "system" as const,
    createdAt: input.createdAt
  };
}

function getFindingSeverity(matchState: MatchCandidate["matchState"]) {
  return FINDING_SEVERITY[matchState] ?? 0;
}

async function loadPolicyScope(
  db: WorkerDb,
  policyVersion: string
): Promise<ScreeningPolicyConfig> {
  const policy = await db.policy.findFirst({
    where: { version: policyVersion }
  });
  const fallback = getPolicyConfig(
    policyVersion.startsWith("policy.v") ? policyVersion.split(".").slice(0, 2).join(".") : undefined
  );

  if (!policy?.config || typeof policy.config !== "object" || Array.isArray(policy.config)) {
    return fallback;
  }

  return resolveScreeningScope({
    ...fallback,
    ...(policy.config as Record<string, unknown>)
  });
}

async function getLatestIdentityPreparationPayload(
  db: WorkerDb,
  caseId: string
): Promise<IdentityPreparationPayload | null> {
  const event = await db.caseEvent.findFirst({
    where: {
      caseId,
      eventType: "identity_variants_prepared"
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  if (!event?.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) {
    return null;
  }

  const payload = event.payload as Record<string, unknown>;

  return {
    baseVariants: toStringArray(payload.baseVariants),
    mergedVariants: toStringArray(payload.mergedVariants),
    searchPlan: parseSearchPlan(payload.searchPlan),
    timeWindowYears:
      typeof payload.timeWindowYears === "number" ? payload.timeWindowYears : 10
  };
}

function buildMergedVariants(subject: CaseSubject, variantLabels: string[]) {
  return buildIdentityVariants({
    ...subject,
    aliases: uniqueStrings([...(subject.aliases ?? []), ...variantLabels])
  });
}

function buildSearchPlannerInput(subject: CaseSubject) {
  return {
    subjectName: subject.displayName,
    legalName: subject.legalName,
    aliases: subject.aliases ?? [],
    entityType: subject.entityType === "person" ? "person" : "organization",
    jurisdiction: subject.jurisdiction,
    dateOfBirth: subject.dateOfBirth,
    registrationNumber: subject.registrationNumber,
    website: subject.website,
    timeWindowYears: 10
  } as const;
}

async function runTavilySearchQueries(
  client: ReturnType<typeof createTavilyClientFromEnv>,
  queries: string[],
  options: {
    maxResults: number;
    topic: "general" | "news" | "finance";
  }
) {
  const deduped = uniqueStrings(queries).slice(0, 6);
  const results = new Map<string, TavilySearchResult>();

  console.info("[tavily] running search batch", {
    queryCount: deduped.length,
    topic: options.topic,
    maxResults: options.maxResults,
    queries: deduped
  });

  for (const query of deduped) {
    const response = await client.search({
      query,
      topic: options.topic,
      search_depth: "advanced",
      max_results: options.maxResults,
      include_answer: false,
      include_raw_content: false
    });

    console.info("[tavily] search completed", {
      query,
      requestId: response.request_id,
      resultCount: response.results.length,
      autoParameters: response.auto_parameters ?? null
    });

    for (const result of response.results) {
      const current = results.get(result.url);
      if (!current || (result.score ?? 0) > (current.score ?? 0)) {
        results.set(result.url, result);
      }
    }
  }

  return [...results.values()].sort(
    (left, right) => (right.score ?? 0) - (left.score ?? 0)
  );
}

function parseSearchPlan(value: unknown): SearchPlan {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {
      extraSearchVariants: [],
      negativeNewsQueries: [],
      exactEntityQueries: [],
      jurisdictionHints: [],
      officialRegistryQueries: [],
      keyPersonQueries: [],
      relatedPartyQueries: []
    };
  }

  const record = value as Record<string, unknown>;
  return {
    extraSearchVariants: toStringArray(record.extraSearchVariants),
    negativeNewsQueries: toStringArray(record.negativeNewsQueries),
    exactEntityQueries: toStringArray(record.exactEntityQueries),
    jurisdictionHints: toStringArray(record.jurisdictionHints),
    officialRegistryQueries: toStringArray(record.officialRegistryQueries),
    keyPersonQueries: toStringArray(record.keyPersonQueries),
    relatedPartyQueries: toStringArray(record.relatedPartyQueries)
  };
}

function buildLead(input: {
  caseId: string;
  subjectId?: string;
  createdAt: string;
  leadType: Lead["leadType"];
  title: string;
  summary?: string;
  url: string;
  sourceDomain: string;
  language?: string;
  jurisdictionHint?: string;
  discoveredBy: Lead["discoveredBy"];
  relevanceScore?: number;
  status: Lead["status"];
  verificationOutcome?: Lead["verificationOutcome"];
  artifactRefs?: string[];
  sourceRefs?: string[];
}): Lead {
  return {
    id: randomUUID(),
    caseId: input.caseId,
    subjectId: input.subjectId,
    leadType: input.leadType,
    title: input.title,
    summary: input.summary,
    url: input.url,
    sourceDomain: input.sourceDomain,
    language: input.language,
    jurisdictionHint: input.jurisdictionHint,
    discoveredBy: input.discoveredBy,
    discoveredAt: input.createdAt,
    relevanceScore: input.relevanceScore,
    status: input.status,
    verificationOutcome: input.verificationOutcome,
    artifactRefs: input.artifactRefs ?? [],
    sourceRefs: input.sourceRefs ?? []
  };
}

function dedupeLeadDrafts(drafts: LeadDraft[]) {
  const byUrl = new Map<string, LeadDraft>();

  for (const draft of drafts) {
    const current = byUrl.get(draft.url);
    if (!current || (draft.relevanceScore ?? 0) > (current.relevanceScore ?? 0)) {
      byUrl.set(draft.url, draft);
    }
  }

  return [...byUrl.values()];
}

function dedupeLeadsByUrl(leads: Lead[]) {
  const byUrl = new Map<string, Lead>();

  for (const lead of leads) {
    const current = byUrl.get(lead.url);
    if (!current || (lead.relevanceScore ?? 0) > (current.relevanceScore ?? 0)) {
      byUrl.set(lead.url, lead);
    }
  }

  return [...byUrl.values()];
}

function uniqueStrings(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => String(item)).filter(Boolean);
}

function safeSourceDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function containsNegativeSignal(results: TavilySearchResult[]) {
  return results.some((result) =>
    hasNegativeSignal(`${result.title} ${result.content}`)
  );
}

function hasNegativeSignal(value: string) {
  const lowered = value.toLowerCase();
  return [
    "sanction",
    "fraud",
    "corruption",
    "bribery",
    "lawsuit",
    "money laundering",
    "court"
  ].some((term) => lowered.includes(term));
}

async function executeCHLinkedPartyResolution(
  db: WorkerDb,
  caseId: string,
  subject: CaseSubject,
  _policyScope: ScreeningPolicyConfig,
  now: string
) {
  if (subject.entityType === "person" || !subject.registrationNumber) {
    return;
  }

  const companyNumber = subject.registrationNumber;
  const company = await getCompanyByNumber(companyNumber);
  if (!company) return;

  const [officers, pscList] = await Promise.all([
    getCompanyOfficers(companyNumber),
    getCompanyPSC(companyNumber)
  ]);

  const activeOfficers = officers.filter((o) => !o.resignedOn);
  const activePSC = pscList.filter((p) => !p.ceasedOn && p.name);

  if (activeOfficers.length === 0 && activePSC.length === 0) return;

  for (const officer of activeOfficers) {
    const subjectId = randomUUID();
    await db.caseSubject.create({
      data: {
        id: subjectId,
        caseId,
        role: officer.role.includes("director") ? "director" : "officer",
        entityType: "person",
        displayName: officer.name,
        legalName: officer.name,
        aliases: [],
        nationality: officer.nationality ? [officer.nationality] : [],
        addresses: [],
        jurisdiction: company.jurisdiction ?? null,
        createdAt: new Date(now),
        updatedAt: new Date(now)
      }
    });

    await createOwnershipEdge(db, {
      id: randomUUID(),
      caseId,
      fromSubjectId: subject.id,
      toSubjectId: subjectId,
      relationshipType: officer.role.includes("director") ? "director" : "officer",
      verificationState: "candidate_lead",
      evidenceTier: "not_applicable",
      sourceRefs: ["companies-house"],
      artifactRefs: [],
      createdBy: "system",
      createdAt: now
    });
  }

  for (const psc of activePSC) {
    const subjectId = randomUUID();
    const isOwnership =
      (psc.naturesOfControl ?? []).some((n) =>
        n.includes("ownership") || n.includes("voting")
      );

    await db.caseSubject.create({
      data: {
        id: subjectId,
        caseId,
        role: "ubo",
        entityType: psc.kind.includes("corporate") ? "organization" : "person",
        displayName: psc.name!,
        legalName: psc.name!,
        aliases: [],
        nationality: [],
        addresses: [],
        jurisdiction: company.jurisdiction ?? null,
        createdAt: new Date(now),
        updatedAt: new Date(now)
      }
    });

    await createOwnershipEdge(db, {
      id: randomUUID(),
      caseId,
      fromSubjectId: subject.id,
      toSubjectId: subjectId,
      relationshipType: isOwnership ? "beneficial_owner" : "control_lead",
      verificationState: "candidate_lead",
      evidenceTier: "not_applicable",
      sourceRefs: ["companies-house"],
      artifactRefs: [],
      createdBy: "system",
      createdAt: now
    });
  }

  await appendCaseEvent(db, {
    id: randomUUID(),
    caseId,
    actorType: "agent",
    eventType: "registry_linked_parties_resolved",
    summary: `Companies House lookup resolved ${activeOfficers.length} officer(s) and ${activePSC.length} PSC record(s) for ${company.companyName}.`,
    payload: {
      companyNumber,
      companyName: company.companyName,
      officerCount: activeOfficers.length,
      pscCount: activePSC.length
    },
    createdAt: now
  });
}
