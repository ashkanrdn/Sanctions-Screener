import { z } from "zod";
import { generateStructuredObjectWithFallback } from "../runtime";

export type OwnershipInput = {
  subjectName: string;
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

const ownerSchema = z.object({
  name: z.string(),
  role: z.string(),
  ownershipPct: z.number().min(0).max(100).optional(),
  nationality: z.string().optional(),
  sanctionsRisk: z.enum(["unknown", "low", "elevated", "high"]).optional(),
  sourceUrl: z.string().optional()
});

const ownershipOutputSchema = z.object({
  owners: z.array(ownerSchema),
  uboChain: z.array(z.string()),
  totalKnownOwnership: z.number().min(0).max(100).optional(),
  registryUrl: z.string().optional(),
  ownershipOpaque: z.boolean(),
  confidence: z.number().min(0).max(1),
  ownershipSummary: z.string()
});

export type OwnershipOutput = z.infer<typeof ownershipOutputSchema>;

function buildHeuristicOwnership(input: OwnershipInput): OwnershipOutput {
  void input;
  return {
    owners: [],
    uboChain: [],
    ownershipOpaque: true,
    confidence: 0.1,
    ownershipSummary: "Heuristic fallback — ownership data not extracted."
  };
}

export async function analyzeOwnership(input: OwnershipInput): Promise<OwnershipOutput> {
  const resultSummary = input.searchResults
    .slice(0, 8)
    .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${(r.content ?? "").slice(0, 400)}`)
    .join("\n\n");

  return generateStructuredObjectWithFallback({
    system: `You are a corporate ownership analyst specializing in beneficial ownership research for AML due diligence.
Extract ownership structure from available sources (corporate filings, registry records, news, investor pages).
Identify: direct owners, beneficial owners (UBOs), ownership percentages, control mechanisms.
Flag ownership as opaque if the chain cannot be traced to a natural person.
Note any owners from high-risk jurisdictions or with potential sanctions exposure.`,
    prompt: `Entity to analyze:
- Name: ${input.subjectName}
- Type: ${input.entityType}
- Jurisdiction: ${input.jurisdiction ?? "unknown"}
- Registration number: ${input.registrationNumber ?? "unknown"}

Sources:
${resultSummary}

Extract ownership structure. For each owner, identify their role and estimate ownership percentage if possible.
Trace the UBO chain if data allows. Indicate if ownership structure is opaque.`,
    schema: ownershipOutputSchema,
    fallback: () => buildHeuristicOwnership(input),
    env: input.env
  });
}
