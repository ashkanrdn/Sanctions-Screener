import { z } from "zod";

import { idSchema, isoDatetimeSchema, jsonRecordSchema } from "./shared";

export const caseEventSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  actorType: z.enum(["system", "agent", "rules", "analyst", "worker"]),
  actorId: z.string().optional(),
  eventType: z.string().min(1),
  summary: z.string().min(1),
  payload: jsonRecordSchema,
  createdAt: isoDatetimeSchema
});

export type CaseEvent = z.infer<typeof caseEventSchema>;
