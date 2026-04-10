import { z } from "zod";

import { idSchema, isoDatetimeSchema, jsonRecordSchema } from "./shared";

export const matchStateSchema = z.enum([
  "confirmed_hit",
  "possible_hit",
  "no_hit",
  "inconclusive"
]);

export const reasoningLevelSchema = z.enum([
  "exact_identifier",
  "strong_biographical_corroboration",
  "official_alias_match",
  "alias_compatible",
  "fuzzy_name_only",
  "conflict_found",
  "insufficient_data"
]);

export const scoreBreakdownSchema = z
  .object({
    overall: z.number().optional(),
    name: z.number().optional(),
    dob: z.number().optional(),
    nationality: z.number().optional(),
    identifiers: z.number().optional(),
    address: z.number().optional()
  })
  .passthrough();

export const matchCandidateSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  subjectId: idSchema,
  sourceListId: z.string().min(1),
  sourceSnapshotId: idSchema,
  sourceEntityId: z.string().min(1),
  queryVariant: z.string().min(1),
  matchState: matchStateSchema,
  reasoningLevel: reasoningLevelSchema,
  scores: scoreBreakdownSchema,
  matchedFields: jsonRecordSchema,
  conflictingFields: jsonRecordSchema,
  missingFields: z.array(z.string()),
  assessmentSummary: z.string().min(1),
  recommendedAction: z.enum([
    "accept_hit",
    "analyst_review",
    "dismiss_candidate",
    "gather_more_identifiers"
  ]),
  assessedBy: z.enum(["rules", "agent", "analyst"]),
  assessedAt: isoDatetimeSchema
});

export type MatchCandidate = z.infer<typeof matchCandidateSchema>;
