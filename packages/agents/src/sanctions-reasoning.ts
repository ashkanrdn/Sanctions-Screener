import { z } from "zod";
import { generateStructuredObjectWithReasoning } from "./runtime";

export type SanctionsReasoningInput = {
  subjectName: string;
  subjectLegalName?: string;
  entityType: string;
  jurisdiction?: string;
  registrationNumber?: string;
  dateOfBirth?: string;
  candidates: Array<{
    candidateId: string;
    matchState: "possible_hit" | "inconclusive";
    sourceListId: string;
    sourceEntityId: string;
    queryVariant: string;
    scores: Record<string, number>;
    matchedFields: string[];
    conflictingFields: string[];
    missingFields: string[];
    assessmentSummary: string;
  }>;
  env?: NodeJS.ProcessEnv;
};

const sanctionsReasoningOutputSchema = z.object({
  revisedCandidates: z.array(
    z.object({
      candidateId: z.string(),
      revisedMatchState: z.enum(["confirmed_hit", "possible_hit", "inconclusive", "no_hit"]),
      rationale: z.string(),
      confidence: z.number().min(0).max(1)
    })
  )
});

export type SanctionsReasoningOutput = z.infer<typeof sanctionsReasoningOutputSchema>;

export async function reasonAboutSanctionsCandidates(
  input: SanctionsReasoningInput
): Promise<SanctionsReasoningOutput> {
  if (input.candidates.length === 0) {
    return { revisedCandidates: [] };
  }

  const candidateSummaries = input.candidates
    .map(
      (c, i) =>
        `Candidate ${i + 1} (ID: ${c.candidateId}):
  - Source: ${c.sourceListId}
  - Match state: ${c.matchState}
  - Query variant matched: "${c.queryVariant}"
  - Scores: ${JSON.stringify(c.scores)}
  - Matched fields: ${c.matchedFields.join(", ") || "none"}
  - Conflicting fields: ${c.conflictingFields.join(", ") || "none"}
  - Missing fields: ${c.missingFields.join(", ") || "none"}
  - Assessment summary: ${c.assessmentSummary}`
    )
    .join("\n\n");

  return generateStructuredObjectWithReasoning({
    system: `You are a sanctions analyst specializing in AML due diligence.
Your task is to re-evaluate ambiguous sanctions list matches using contextual reasoning beyond raw scoring.
Consider: name transliteration variants, cultural naming conventions, jurisdiction consistency,
identifier overlaps, and whether conflicting fields genuinely rule out a match or are simply missing data.
Be conservative — when in doubt, keep as possible_hit rather than dismissing.`,
    prompt: `Subject under investigation:
- Name: ${input.subjectName}
- Legal name: ${input.subjectLegalName ?? "n/a"}
- Entity type: ${input.entityType}
- Jurisdiction: ${input.jurisdiction ?? "unknown"}
- Registration number: ${input.registrationNumber ?? "n/a"}
- Date of birth: ${input.dateOfBirth ?? "n/a"}

Ambiguous sanctions candidates to re-evaluate:

${candidateSummaries}

For each candidate, determine the revised match state and provide your reasoning.
Return confirmed_hit only if you are highly confident (>85%) this is the same entity.
Return no_hit only if there is a clear and specific conflict that rules out the match.`,
    schema: sanctionsReasoningOutputSchema,
    fallback: () => ({
      revisedCandidates: input.candidates.map((candidate) => ({
        candidateId: candidate.candidateId,
        revisedMatchState: candidate.matchState,
        rationale: "Gemini reasoning unavailable; preserving deterministic sanctions assessment.",
        confidence: 0.5
      }))
    }),
    env: input.env
  });
}
