import { z } from "zod";
import { generateStructuredObjectWithFallback } from "../runtime";

export type AdverseMediaInput = {
  subjectName: string;
  entityType: string;
  jurisdiction?: string;
  timeWindowYears: number;
  searchResults: Array<{
    title: string;
    url: string;
    content?: string;
    publishedDate?: string;
    score?: number;
  }>;
  researchContent?: string;
  env?: NodeJS.ProcessEnv;
};

const incidentSchema = z.object({
  date: z.string().optional(),
  title: z.string(),
  summary: z.string(),
  url: z.string(),
  category: z.enum([
    "sanctions",
    "fraud",
    "corruption",
    "money_laundering",
    "regulatory_action",
    "court_proceeding",
    "criminal_charge",
    "civil_lawsuit",
    "negative_news",
    "reputational_risk",
    "other"
  ]),
  severity: z.enum(["low", "medium", "high"]),
  subjectConfidence: z.number().min(0).max(1)
});

const adverseMediaOutputSchema = z.object({
  incidents: z.array(incidentSchema),
  courtRecords: z.array(z.string()),
  newsLinks: z.array(z.string()),
  timelineStart: z.string().optional(),
  timelineEnd: z.string().optional(),
  overallSeverity: z.enum(["none", "low", "medium", "high", "critical"]),
  adverseMediaSummary: z.string()
});

export type AdverseMediaOutput = z.infer<typeof adverseMediaOutputSchema>;

function buildHeuristicAdverseMedia(input: AdverseMediaInput): AdverseMediaOutput {
  void input;
  return {
    incidents: [],
    courtRecords: [],
    newsLinks: [],
    overallSeverity: "none",
    adverseMediaSummary: "Heuristic fallback — adverse media analysis not performed."
  };
}

export async function analyzeAdverseMedia(input: AdverseMediaInput): Promise<AdverseMediaOutput> {
  const searchSummary = input.searchResults
    .slice(0, 10)
    .map(
      (r, i) =>
        `${i + 1}. ${r.title}${r.publishedDate ? ` (${r.publishedDate})` : ""}
   URL: ${r.url}
   ${(r.content ?? "").slice(0, 500)}`
    )
    .join("\n\n");

  const researchSection = input.researchContent
    ? `\n\nDeep research findings:\n${input.researchContent.slice(0, 2000)}`
    : "";

  const sinceYear = new Date().getUTCFullYear() - input.timeWindowYears;

  return generateStructuredObjectWithFallback({
    system: `You are an adverse media analyst conducting due diligence for AML compliance.
Your task is to identify and categorize negative news, court records, regulatory actions, and reputational risks
related to the subject from the provided sources.

For each incident:
- Only include items where the subject is clearly the party involved (not just mentioned peripherally)
- Estimate subjectConfidence (0-1): how confident are you this incident involves this specific subject
- Categorize accurately — court proceedings, regulatory actions, and criminal charges are most significant
- Note severity: high = criminal conviction/sanctions/major regulatory fine, medium = investigation/civil suit, low = reputational/minor

Time window: incidents from ${sinceYear} onwards (${input.timeWindowYears} years).`,
    prompt: `Subject: ${input.subjectName} (${input.entityType}${input.jurisdiction ? `, ${input.jurisdiction}` : ""})

Search results and research:
${searchSummary}${researchSection}

Identify all adverse media incidents, court records, and regulatory actions.
Provide an overall severity assessment.`,
    schema: adverseMediaOutputSchema,
    fallback: () => buildHeuristicAdverseMedia(input),
    env: input.env
  });
}
