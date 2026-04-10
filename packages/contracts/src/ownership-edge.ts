import { z } from "zod";

import { evidenceTierSchema, idSchema, isoDatetimeSchema } from "./shared";

export const ownershipRelationshipTypeSchema = z.enum([
  "shareholder",
  "beneficial_owner",
  "parent",
  "subsidiary",
  "director",
  "officer",
  "signatory",
  "control_lead",
  "corporate_event_lead"
]);

export const ownershipVerificationStateSchema = z.enum([
  "confirmed",
  "candidate_lead",
  "analyst_accepted_unverified",
  "dismissed",
  "unknown"
]);

export const ownershipEdgeSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  fromSubjectId: idSchema,
  toSubjectId: idSchema,
  relationshipType: ownershipRelationshipTypeSchema,
  verificationState: ownershipVerificationStateSchema,
  percentage: z.number().optional(),
  percentageBasis: z
    .enum(["direct", "indirect", "aggregate", "unknown"])
    .optional(),
  effectiveDate: z.string().optional(),
  endDate: z.string().optional(),
  evidenceTier: evidenceTierSchema,
  sourceRefs: z.array(z.string()),
  artifactRefs: z.array(z.string()),
  createdBy: z.enum(["system", "analyst"]).optional(),
  createdAt: isoDatetimeSchema.optional(),
  dispositionByUserId: z.string().optional(),
  dispositionAt: isoDatetimeSchema.optional(),
  dispositionReasonCode: z.string().optional(),
  dispositionNote: z.string().optional()
});

export type OwnershipEdge = z.infer<typeof ownershipEdgeSchema>;
