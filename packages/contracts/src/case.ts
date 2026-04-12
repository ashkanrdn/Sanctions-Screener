import { z } from "zod";

import { idSchema, isoDatetimeSchema, riskRatingSchema } from "./shared";

export const caseStatusSchema = z.enum([
  "draft",
  "queued",
  "investigating",
  "awaiting_analyst",
  "ready_for_final_review",
  "finalized",
  "cancelled",
  "failed"
]);

export const caseModeSchema = z.enum(["quick_screen", "enhanced_dd"]);

export const caseSchema = z.object({
  id: idSchema,
  status: caseStatusSchema,
  ownerUserId: idSchema,
  mode: caseModeSchema,
  policyVersion: z.string().min(1),
  primarySubjectId: idSchema,
  isArchived: z.boolean().default(false),
  sourceSnapshotSetId: z.string().min(1).optional(),
  currentPhase: z.string().min(1).optional(),
  finalRiskRating: riskRatingSchema.optional(),
  analystOverrideApplied: z.boolean(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
  finalizedAt: isoDatetimeSchema.optional()
});

export type Case = z.infer<typeof caseSchema>;
