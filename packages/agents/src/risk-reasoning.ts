import { z } from "zod";
import { generateStructuredObjectWithReasoning } from "./runtime";

export type RiskReasoningInput = {
  subjectName: string;
  entityType: string;
  jurisdiction?: string;
  candidates: Array<{
    sourceListId: string;
    matchState: string;
    reasoningLevel: string;
    assessmentSummary: string;
  }>;
  findings: Array<{
    category: string;
    status: string;
    title: string;
    evidenceTier?: string | null;
  }>;
  leads: Array<{
    leadType: string;
    status: string;
    title: string;
    relevanceScore?: number | null;
  }>;
  sourceCoverage: Array<{
    sourceDefinitionId: string;
    coverageState: string;
    requiredByPolicy: boolean;
  }>;
  ownershipEdgeCount: number;
  env?: NodeJS.ProcessEnv;
};

const riskReasoningOutputSchema = z.object({
  rating: z.enum(["low", "high", "critical", "incomplete"]),
  rationale: z.string(),
  blockingFactors: z.array(z.string()),
  mitigatingFactors: z.array(z.string()),
  recommendedAction: z.string()
});

const HIGH_RISK_JURISDICTIONS = new Set([
  "IR",
  "Iran",
  "RU",
  "Russia",
  "KP",
  "North Korea",
  "DPRK",
  "SY",
  "Syria",
  "CU",
  "Cuba",
  "VE",
  "Venezuela",
  "MM",
  "Myanmar",
  "Burma",
  "BY",
  "Belarus",
  "SD",
  "Sudan",
  "YE",
  "Yemen",
  "LY",
  "Libya",
  "ZW",
  "Zimbabwe",
  "SO",
  "Somalia",
  "CD",
  "Congo",
  "CF",
  "Central African Republic",
  "HT",
  "Haiti",
  "NI",
  "Nicaragua",
  "ML",
  "Mali"
]);

export type RiskReasoningOutput = z.infer<typeof riskReasoningOutputSchema>;

export async function reasonAboutRisk(input: RiskReasoningInput): Promise<RiskReasoningOutput> {
  const confirmedHits = input.candidates.filter((c) => c.matchState === "confirmed_hit");
  const possibleHits = input.candidates.filter((c) => c.matchState === "possible_hit");
  const adverseLeads = input.leads.filter((l) => l.leadType === "adverse_media");
  const blockedSources = input.sourceCoverage.filter(
    (s) =>
      s.requiredByPolicy &&
      (s.coverageState === "unavailable" || s.coverageState === "blocked")
  );

  const candidateSummary = input.candidates.length
    ? input.candidates
        .map((c) => `- [${c.matchState}] ${c.sourceListId}: ${c.assessmentSummary}`)
        .join("\n")
    : "No sanctions candidates found.";

  const findingSummary = input.findings.length
    ? input.findings.map((f) => `- [${f.category}/${f.status}] ${f.title}`).join("\n")
    : "No findings.";

  const leadSummary = input.leads.length
    ? input.leads
        .map((l) => `- [${l.leadType}/${l.status}] ${l.title}`)
        .join("\n")
    : "No leads.";

  const coverageSummary = blockedSources.length
    ? `${blockedSources.length} required source(s) blocked/unavailable: ${blockedSources.map((s) => s.sourceDefinitionId).join(", ")}`
    : "All required sources searched.";
  const highRiskJurisdiction = isHighRiskJurisdiction(input.jurisdiction);
  const opaqueOwnership = input.ownershipEdgeCount === 0;
  const hasHighRiskOpacity = highRiskJurisdiction && opaqueOwnership;

  return generateStructuredObjectWithReasoning({
    system: `You are a senior AML risk analyst evaluating due diligence case data.
Your task is to produce a final risk rating and written rationale based on all available evidence.

Rating guidelines:
- critical: confirmed sanctions hit, or multiple severe adverse media signals with confirmed identity
- high: possible/inconclusive sanctions hit, or significant adverse media, or high-risk jurisdiction with opacity
- low: no sanctions signals, no adverse media, entity fully verified, clean coverage
- incomplete: required data sources were unavailable/blocked, preventing a defensible conclusion

Provide a professional rationale suitable for compliance documentation.`,
    prompt: `Subject: ${input.subjectName} (${input.entityType}${input.jurisdiction ? `, ${input.jurisdiction}` : ""})

Sanctions candidates (${input.candidates.length}):
${candidateSummary}

Findings (${input.findings.length}):
${findingSummary}

OSINT leads (${input.leads.length}, ${adverseLeads.length} adverse media):
${leadSummary}

Source coverage: ${coverageSummary}

Ownership edges found: ${input.ownershipEdgeCount}

Confirmed hits: ${confirmedHits.length}
Possible/inconclusive hits: ${possibleHits.length}

    Based on all available evidence, determine the final risk rating and provide your reasoning.`,
    schema: riskReasoningOutputSchema,
    fallback: () => ({
      rating: (
        blockedSources.length > 0
          ? "incomplete"
          : confirmedHits.length > 0
            ? "critical"
            : possibleHits.length > 0 || hasHighRiskOpacity
              ? "high"
            : "low"
      ) as "low" | "high" | "critical" | "incomplete",
      rationale: "Gemini reasoning unavailable; using conservative deterministic fallback.",
      blockingFactors: [
        ...blockedSources.map((source) => `${source.sourceDefinitionId}:${source.coverageState}`),
        ...(confirmedHits.length > 0 ? ["confirmed_sanctions_hit"] : []),
        ...(possibleHits.length > 0 ? ["ambiguous_sanctions_candidate"] : []),
        ...(adverseLeads.length > 0 ? ["adverse_media_signal"] : []),
        ...(hasHighRiskOpacity
          ? [
              `high_risk_jurisdiction:${String(input.jurisdiction ?? "unknown")}`,
              "ownership_opaque"
            ]
          : [])
      ],
      mitigatingFactors:
        blockedSources.length === 0
          ? [
              "Required sources completed.",
              ...(confirmedHits.length === 0 &&
              possibleHits.length === 0 &&
              adverseLeads.length === 0 &&
              !hasHighRiskOpacity
                ? ["No material risk indicators were found in the available data."]
                : [])
            ]
          : [],
      recommendedAction:
        blockedSources.length > 0
          ? "Resolve required coverage gaps."
          : confirmedHits.length > 0
            ? "Escalate immediately for sanctions disposition."
            : possibleHits.length > 0 || hasHighRiskOpacity
              ? "Analyst review required."
              : "No blocking issues identified."
    }),
    env: input.env
  });
}

function isHighRiskJurisdiction(jurisdiction: string | undefined) {
  if (!jurisdiction) {
    return false;
  }

  return HIGH_RISK_JURISDICTIONS.has(jurisdiction.trim());
}
