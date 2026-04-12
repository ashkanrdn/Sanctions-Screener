import { z } from "zod";

import { idSchema, isoDatetimeSchema } from "./shared";

export const leadTypeSchema = z.enum([
  "official_registry",
  "official_filing",
  "adverse_media",
  "corporate_event",
  "court_record",
  "possible_related_party",
  "ownership_signal",
  "identity_disambiguation",
  "other"
]);

export const leadStatusSchema = z.enum([
  "new",
  "verified",
  "dismissed",
  "needs_follow_up",
  "converted"
]);

export const leadVerificationOutcomeSchema = z.enum([
  "confirmed_source",
  "useful_but_unverified",
  "not_relevant",
  "duplicate",
  "blocked",
  "error"
]);

export const leadSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  subjectId: idSchema.optional(),
  leadType: leadTypeSchema,
  title: z.string().min(1),
  summary: z.string().optional(),
  url: z.string().min(1),
  sourceDomain: z.string().min(1),
  language: z.string().optional(),
  jurisdictionHint: z.string().optional(),
  discoveredBy: z.enum([
    "google_api",
    "jina_search",
    "exa",
    "analyst",
    "tavily_search",
    "tavily_research",
    "agent"
  ]),
  discoveredAt: isoDatetimeSchema,
  relevanceScore: z.number().optional(),
  status: leadStatusSchema,
  verificationOutcome: leadVerificationOutcomeSchema.optional(),
  convertedToType: z
    .enum(["finding", "ownership_edge", "source_coverage", "subject"])
    .optional(),
  convertedToId: z.string().optional(),
  artifactRefs: z.array(z.string()),
  sourceRefs: z.array(z.string())
});

export type Lead = z.infer<typeof leadSchema>;
