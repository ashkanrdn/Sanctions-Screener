import { z } from "zod";

import {
  caseSubjectEntityTypeSchema,
  leadTypeSchema
} from "@aml-dd/contracts";

const boundedEntityTypeSchema = caseSubjectEntityTypeSchema.extract([
  "person",
  "organization"
]);

export const searchPlannerInputSchema = z.object({
  subjectName: z.string().min(1),
  legalName: z.string().optional(),
  aliases: z.array(z.string()).default([]),
  entityType: boundedEntityTypeSchema,
  jurisdiction: z.string().optional(),
  dateOfBirth: z.string().optional(),
  registrationNumber: z.string().optional(),
  website: z.string().optional(),
  timeWindowYears: z.number().int().min(1).max(25).default(10)
});

export const searchPlanSchema = z.object({
  extraSearchVariants: z.array(z.string()).default([]),
  negativeNewsQueries: z.array(z.string()).default([]),
  exactEntityQueries: z.array(z.string()).default([]),
  jurisdictionHints: z.array(z.string()).default([]),
  officialRegistryQueries: z.array(z.string()).default([]),
  keyPersonQueries: z.array(z.string()).default([]),
  relatedPartyQueries: z.array(z.string()).default([])
});

export const discoveredBySchema = z.enum([
  "tavily_search",
  "tavily_research",
  "agent"
]);

export const leadDraftSchema = z.object({
  leadType: leadTypeSchema,
  title: z.string().min(1),
  summary: z.string().optional(),
  url: z.string().min(1),
  sourceDomain: z.string().min(1),
  language: z.string().optional(),
  jurisdictionHint: z.string().optional(),
  discoveredBy: discoveredBySchema,
  relevanceScore: z.number().min(0).max(1).optional(),
  artifactRefs: z.array(z.string()).default([]),
  sourceRefs: z.array(z.string()).default([])
});

export const entityResolutionCandidateSchema = z.object({
  legalName: z.string().min(1),
  entityType: boundedEntityTypeSchema,
  incorporationJurisdiction: z.string().optional(),
  sourceUrl: z.string().min(1),
  sourceDomain: z.string().min(1),
  confidence: z.number().min(0).max(1),
  website: z.string().optional(),
  registrationNumber: z.string().optional(),
  rationale: z.string().min(1)
});

export const entityResolutionHypothesisSchema = z.object({
  bestLegalName: z.string().optional(),
  entityType: boundedEntityTypeSchema.optional(),
  incorporationJurisdiction: z.string().optional(),
  confidence: z.number().min(0).max(1),
  supportingSourceUrls: z.array(z.string()).default([]),
  winningCandidates: z.array(entityResolutionCandidateSchema).default([]),
  additionalCandidates: z.array(entityResolutionCandidateSchema).default([])
});

export const registryAccessModeSchema = z.enum([
  "public",
  "account_required",
  "blocked",
  "unknown"
]);

export const registryCandidateSchema = z.object({
  name: z.string().min(1),
  registryUrl: z.string().min(1),
  sourceDomain: z.string().min(1),
  accessMode: registryAccessModeSchema,
  confidence: z.number().min(0).max(1),
  official: z.boolean(),
  rationale: z.string().min(1)
});

export const registryDiscoveryResultSchema = z.object({
  officialRegistryUrl: z.string().optional(),
  accessMode: registryAccessModeSchema,
  incorporationJurisdiction: z.string().optional(),
  fallbackUrls: z.array(z.string()).default([]),
  winningCandidates: z.array(registryCandidateSchema).default([]),
  supportingSourceUrls: z.array(z.string()).default([])
});

export const subjectUpgradeDecisionSchema = z.object({
  shouldUpgrade: z.boolean(),
  reason: z.string().min(1),
  legalName: z.string().optional(),
  entityType: boundedEntityTypeSchema.optional(),
  jurisdiction: z.string().optional(),
  registrationNumber: z.string().optional(),
  website: z.string().optional(),
  sourceUrl: z.string().optional(),
  sourceDomain: z.string().optional()
});

export type SearchPlannerInput = z.infer<typeof searchPlannerInputSchema>;
export type SearchPlan = z.infer<typeof searchPlanSchema>;
export type LeadDraft = z.infer<typeof leadDraftSchema>;
export type EntityResolutionCandidate = z.infer<
  typeof entityResolutionCandidateSchema
>;
export type EntityResolutionHypothesis = z.infer<
  typeof entityResolutionHypothesisSchema
>;
export type RegistryAccessMode = z.infer<typeof registryAccessModeSchema>;
export type RegistryCandidate = z.infer<typeof registryCandidateSchema>;
export type RegistryDiscoveryResult = z.infer<
  typeof registryDiscoveryResultSchema
>;
export type SubjectUpgradeDecision = z.infer<
  typeof subjectUpgradeDecisionSchema
>;
