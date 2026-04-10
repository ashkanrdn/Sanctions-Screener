import { z } from "zod";

import { evidenceTierSchema, idSchema, isoDatetimeSchema } from "./shared";

export const findingCategorySchema = z.enum([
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
]);

export const findingStatusSchema = z.enum([
  "system_generated",
  "analyst_confirmed",
  "analyst_dismissed",
  "accepted_unverified",
  "needs_follow_up",
  "superseded"
]);

export const findingSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  subjectId: idSchema.optional(),
  category: findingCategorySchema,
  status: findingStatusSchema,
  evidenceTier: evidenceTierSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceRefs: z.array(z.string()),
  artifactRefs: z.array(z.string()),
  relatedMatchCandidateIds: z.array(z.string()),
  relatedOwnershipEdgeIds: z.array(z.string()),
  createdBy: z.enum(["system", "analyst"]),
  createdAt: isoDatetimeSchema,
  dispositionByUserId: z.string().optional(),
  dispositionAt: isoDatetimeSchema.optional(),
  dispositionReasonCode: z.string().optional(),
  dispositionNote: z.string().optional()
});

export type Finding = z.infer<typeof findingSchema>;
