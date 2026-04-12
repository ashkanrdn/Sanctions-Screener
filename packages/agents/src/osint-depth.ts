import { z } from "zod";
import { generateStructuredObjectWithFallback } from "./runtime";

export type OsintDepthInput = {
  subjectName: string;
  entityType: string;
  jurisdiction?: string;
  initialSearchResults: Array<{
    title: string;
    url: string;
    content?: string;
    score?: number;
  }>;
  env?: NodeJS.ProcessEnv;
};

const osintDepthOutputSchema = z.object({
  runDeepResearch: z.boolean(),
  additionalQueries: z.array(z.string()).max(3),
  depthRationale: z.string()
});

export type OsintDepthOutput = z.infer<typeof osintDepthOutputSchema>;

function buildHeuristicOsintDepth(input: OsintDepthInput): OsintDepthOutput {
  const negativeTerms = [
    "sanction", "fraud", "corruption", "bribery", "laundering",
    "court", "lawsuit", "indictment", "arrested", "convicted",
    "scandal", "investigation", "penalty", "fine", "banned"
  ];

  const allText = input.initialSearchResults
    .map((r) => `${r.title} ${r.content ?? ""}`)
    .join(" ")
    .toLowerCase();

  const hitCount = negativeTerms.filter((t) => allText.includes(t)).length;
  const runDeepResearch = hitCount >= 2;

  return {
    runDeepResearch,
    additionalQueries: runDeepResearch
      ? [
          `"${input.subjectName}" court records legal proceedings`,
          `"${input.subjectName}" government investigation enforcement action`,
          `"${input.subjectName}" ownership structure beneficial owner`
        ]
      : [],
    depthRationale: runDeepResearch
      ? `Found ${hitCount} negative signal terms in initial results — triggering deep research.`
      : "Initial results show no strong negative signals — shallow OSINT sufficient."
  };
}

export async function evaluateOsintDepth(input: OsintDepthInput): Promise<OsintDepthOutput> {
  const resultSummary = input.initialSearchResults
    .slice(0, 10)
    .map((r, i) => `${i + 1}. [${r.score?.toFixed(2) ?? "?"}] ${r.title}\n   ${r.url}`)
    .join("\n");

  return generateStructuredObjectWithFallback({
    system: `You are an OSINT analyst deciding whether initial search results warrant deeper investigation.
Evaluate the content of initial web search results for a due diligence subject.
Decide: (1) should we run a deep research pass, (2) what additional targeted queries would help.
Focus on: adverse media signals, sanctions links, regulatory actions, court records, ownership opacity.`,
    prompt: `Subject: ${input.subjectName} (${input.entityType}${input.jurisdiction ? `, ${input.jurisdiction}` : ""})

Initial search results (${input.initialSearchResults.length} total):
${resultSummary}

Should we run deep research? What additional queries would surface more signal?
Suggest at most 3 additional queries if warranted.`,
    schema: osintDepthOutputSchema,
    fallback: () => buildHeuristicOsintDepth(input),
    env: input.env
  });
}
