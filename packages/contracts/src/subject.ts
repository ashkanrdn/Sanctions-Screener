import { z } from "zod";

import { idSchema } from "./shared";

export const caseSubjectRoleSchema = z.enum([
  "primary_subject",
  "linked_person",
  "linked_entity",
  "officer",
  "director",
  "shareholder",
  "ubo",
  "counterparty",
  "candidate_match"
]);

export const caseSubjectEntityTypeSchema = z.enum([
  "person",
  "organization",
  "vessel",
  "aircraft",
  "asset",
  "unknown"
]);

export const caseSubjectSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  role: caseSubjectRoleSchema,
  entityType: caseSubjectEntityTypeSchema,
  displayName: z.string().min(1),
  legalName: z.string().min(1).optional(),
  aliases: z.array(z.string()),
  jurisdiction: z.string().min(1).optional(),
  registrationNumber: z.string().min(1).optional(),
  lei: z.string().min(1).optional(),
  website: z.string().min(1).optional(),
  dateOfBirth: z.string().min(1).optional(),
  nationality: z.array(z.string()).optional(),
  addresses: z.array(z.string()).optional(),
  createdAt: z.string().min(1).optional(),
  updatedAt: z.string().min(1).optional()
});

export type CaseSubject = z.infer<typeof caseSubjectSchema>;
