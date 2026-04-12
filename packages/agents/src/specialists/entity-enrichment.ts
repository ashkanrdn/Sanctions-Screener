import { z } from "zod";
import { generateStructuredObjectWithFallback } from "../runtime";

export type EntityEnrichmentInput = {
  subjectName: string;
  subjectLegalName?: string;
  entityType: string;
  jurisdiction?: string;
  registrationNumber?: string;
  searchResults: Array<{
    title: string;
    url: string;
    content?: string;
    score?: number;
  }>;
  env?: NodeJS.ProcessEnv;
};

const entityEnrichmentOutputSchema = z.object({
  confirmedLegalName: z.string().optional(),
  entityType: z.enum(["person", "organization"]).optional(),
  jurisdiction: z.string().optional(),
  registrationNumber: z.string().optional(),
  incorporationDate: z.string().optional(),
  registryUrl: z.string().optional(),
  confidence: z.number().min(0).max(1),
  sources: z.array(z.string()),
  enrichmentSummary: z.string()
});

export type EntityEnrichmentOutput = z.infer<typeof entityEnrichmentOutputSchema>;

function buildHeuristicEntityEnrichment(input: EntityEnrichmentInput): EntityEnrichmentOutput {
  const topResult = input.searchResults[0];
  return {
    confirmedLegalName: input.subjectLegalName ?? input.subjectName,
    entityType: input.entityType as "person" | "organization",
    jurisdiction: input.jurisdiction,
    registrationNumber: input.registrationNumber,
    confidence: 0.3,
    sources: topResult ? [topResult.url] : [],
    enrichmentSummary: "Heuristic fallback — no AI enrichment performed."
  };
}

export async function enrichEntity(input: EntityEnrichmentInput): Promise<EntityEnrichmentOutput> {
  const resultSummary = input.searchResults
    .slice(0, 8)
    .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${(r.content ?? "").slice(0, 300)}`)
    .join("\n\n");

  return generateStructuredObjectWithFallback({
    system: `You are a corporate intelligence analyst performing entity enrichment for AML due diligence.
Extract and confirm entity details from web search results.
Focus on: official legal name, entity type, country of incorporation, registration number, official registry URL.
Only return information you can directly attribute to a source in the results.
Express confidence honestly — 0.0 if no corroboration, 1.0 if official registry confirms.`,
    prompt: `Subject to enrich:
- Display name: ${input.subjectName}
- Legal name: ${input.subjectLegalName ?? "unknown"}
- Entity type: ${input.entityType}
- Jurisdiction: ${input.jurisdiction ?? "unknown"}
- Registration number: ${input.registrationNumber ?? "unknown"}

Web search results:
${resultSummary}

Extract confirmed entity details. Include the source URLs that support each piece of information.`,
    schema: entityEnrichmentOutputSchema,
    fallback: () => buildHeuristicEntityEnrichment(input),
    env: input.env
  });
}
