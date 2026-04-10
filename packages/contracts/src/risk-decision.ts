import { z } from "zod";

import {
  idSchema,
  isoDatetimeSchema,
  jsonRecordSchema,
  riskRatingSchema
} from "./shared";

export const riskDecisionSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  policyVersion: z.string().min(1),
  rating: riskRatingSchema,
  decisionType: z.enum([
    "suggested_rating",
    "low_blocker",
    "mandatory_edd_referral",
    "final_analyst_rating"
  ]),
  ruleId: z.string().min(1),
  ruleInputs: jsonRecordSchema,
  output: jsonRecordSchema,
  rationale: z.string().min(1),
  relatedFindingIds: z.array(z.string()).optional(),
  relatedMatchCandidateIds: z.array(z.string()).optional(),
  relatedOwnershipEdgeIds: z.array(z.string()).optional(),
  relatedSourceCoverageIds: z.array(z.string()).optional(),
  createdAt: isoDatetimeSchema,
  createdBy: z.enum(["rules", "analyst"])
});

export type RiskDecision = z.infer<typeof riskDecisionSchema>;
