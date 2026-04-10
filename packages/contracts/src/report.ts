import { z } from "zod";

import { idSchema, isoDatetimeSchema, jsonRecordSchema } from "./shared";

export const reportStatusSchema = z.enum(["draft", "final"]);
export const reportFormatSchema = z.enum(["json", "pdf", "docx"]);

export const reportSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  version: z.number().int().positive(),
  status: reportStatusSchema,
  canonicalPayload: jsonRecordSchema,
  generatedFormats: z.array(reportFormatSchema),
  reportHash: z.string().optional(),
  generatedAt: isoDatetimeSchema,
  generatedBy: z.enum(["system", "analyst"])
});

export type Report = z.infer<typeof reportSchema>;
