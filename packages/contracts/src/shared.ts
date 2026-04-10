import { z } from "zod";

export const idSchema = z.string().min(1);
export const isoDatetimeSchema = z.string().min(1);

export const riskRatingSchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
  "incomplete"
]);

export const evidenceTierSchema = z.enum([
  "tier_1",
  "tier_2",
  "tier_3",
  "tier_4",
  "not_applicable"
]);

export const jsonRecordSchema = z.record(z.string(), z.unknown());
