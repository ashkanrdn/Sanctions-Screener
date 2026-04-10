import { z } from "zod";

import { idSchema, isoDatetimeSchema, jsonRecordSchema } from "./shared";

export const sourceDefinitionSchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  sourceType: z.enum([
    "sanctions_list",
    "registry",
    "court",
    "news",
    "web",
    "uploaded_document"
  ]),
  jurisdiction: z.string().optional(),
  officialUrl: z.string().optional(),
  updateCadence: z.string().optional()
});

export const sourceSnapshotSchema = z.object({
  id: idSchema,
  sourceDefinitionId: idSchema,
  fetchedAt: isoDatetimeSchema,
  versionLabel: z.string().optional(),
  contentHash: z.string().optional(),
  parserVersion: z.string().optional(),
  status: z.enum(["available", "failed", "stale", "unavailable", "blocked"]),
  artifactRef: z.string().optional(),
  metadata: jsonRecordSchema.optional()
});

export const evidenceArtifactSchema = z.object({
  id: idSchema,
  caseId: idSchema.optional(),
  sourceDefinitionId: idSchema.optional(),
  sourceSnapshotId: idSchema.optional(),
  artifactType: z.enum([
    "api_response",
    "html",
    "pdf",
    "docx",
    "screenshot",
    "excerpt",
    "translation",
    "upload"
  ]),
  uri: z.string().optional(),
  storageKey: z.string().optional(),
  contentHash: z.string().optional(),
  title: z.string().optional(),
  retrievedAt: isoDatetimeSchema.optional(),
  language: z.string().optional(),
  parentArtifactId: z.string().optional(),
  extractionVersion: z.string().optional(),
  accessLevel: z.enum(["normal", "restricted", "sensitive"])
});

export const sourceCoverageStateSchema = z.enum([
  "not_applicable",
  "not_searched",
  "searched_no_result",
  "found_result",
  "blocked",
  "unavailable",
  "unsupported",
  "stale",
  "error"
]);

export const sourceCoverageSchema = z.object({
  id: idSchema,
  caseId: idSchema,
  sourceDefinitionId: idSchema,
  sourceSnapshotId: idSchema.optional(),
  coverageState: sourceCoverageStateSchema,
  requiredByPolicy: z.boolean(),
  blocksFinalLowRisk: z.boolean(),
  searchedAt: isoDatetimeSchema.optional(),
  querySummary: z.string().optional(),
  variantsUsed: z.array(z.string()).optional(),
  errorCode: z.string().optional(),
  errorSummary: z.string().optional(),
  artifactRefs: z.array(z.string()).default([])
});

export type SourceDefinition = z.infer<typeof sourceDefinitionSchema>;
export type SourceSnapshot = z.infer<typeof sourceSnapshotSchema>;
export type EvidenceArtifact = z.infer<typeof evidenceArtifactSchema>;
export type SourceCoverage = z.infer<typeof sourceCoverageSchema>;
