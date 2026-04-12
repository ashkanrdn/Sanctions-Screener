import type { TavilyResearchResponse, TavilySearchResult } from "@aml-dd/connectors";

import { leadTypeSchema } from "@aml-dd/contracts";

import { generateStructuredObjectWithFallback } from "./runtime";
import { leadDraftSchema, type LeadDraft } from "./types";

const NEGATIVE_KEYWORDS = [
  "sanction",
  "fraud",
  "corruption",
  "bribery",
  "money laundering",
  "indicted",
  "lawsuit",
  "court"
];

export async function generateOsintLeadDrafts(input: {
  jurisdiction?: string;
  searchResults: TavilySearchResult[];
  researchResult?: TavilyResearchResponse;
}): Promise<LeadDraft[]> {
  const schema = leadDraftSchema.array();

  return generateStructuredObjectWithFallback({
    system:
      "You are a due diligence OSINT lead-generation agent. Convert search results into normalized lead drafts only. Do not create findings or conclusions.",
    prompt: JSON.stringify(input),
    schema,
    fallback: () => buildHeuristicLeadDrafts(input)
  });
}

export function buildHeuristicLeadDrafts(input: {
  jurisdiction?: string;
  searchResults: TavilySearchResult[];
  researchResult?: TavilyResearchResponse;
}): LeadDraft[] {
  const drafts = input.searchResults.map((result) => {
    const sourceDomain = safeDomain(result.url);
    const leadType = inferLeadType(result);

    return leadDraftSchema.parse({
      leadType,
      title: result.title,
      summary: result.content.slice(0, 300),
      url: result.url,
      sourceDomain,
      jurisdictionHint: input.jurisdiction,
      discoveredBy: "tavily_search",
      relevanceScore: normalizeScore(result.score),
      artifactRefs: [],
      sourceRefs: []
    });
  });

  const researchDrafts = (input.researchResult?.results ?? []).map((result) =>
    leadDraftSchema.parse({
      leadType: inferLeadType(result),
      title: result.title,
      summary: result.content.slice(0, 300),
      url: result.url,
      sourceDomain: safeDomain(result.url),
      jurisdictionHint: input.jurisdiction,
      discoveredBy: "tavily_research",
      relevanceScore: normalizeScore(result.score),
      artifactRefs: [],
      sourceRefs: []
    })
  );

  return dedupeLeadDrafts([...drafts, ...researchDrafts]);
}

function inferLeadType(result: TavilySearchResult) {
  const text = `${result.title} ${result.content}`.toLowerCase();

  if (NEGATIVE_KEYWORDS.some((keyword) => text.includes(keyword))) {
    return leadTypeSchema.enum.adverse_media;
  }

  if (text.includes("court") || text.includes("judgment") || text.includes("case no")) {
    return leadTypeSchema.enum.court_record;
  }

  if (text.includes("annual report") || text.includes("8-k") || text.includes("10-k")) {
    return leadTypeSchema.enum.official_filing;
  }

  if (
    text.includes("director") ||
    text.includes("shareholder") ||
    text.includes("beneficial owner")
  ) {
    return leadTypeSchema.enum.possible_related_party;
  }

  if (
    safeDomain(result.url).includes(".gov") ||
    safeDomain(result.url).includes("companieshouse") ||
    text.includes("registry")
  ) {
    return leadTypeSchema.enum.official_registry;
  }

  return leadTypeSchema.enum.corporate_event;
}

function safeDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function normalizeScore(score?: number) {
  if (typeof score !== "number") {
    return undefined;
  }

  return Math.min(1, Math.max(0, Number(score.toFixed(3))));
}

function dedupeLeadDrafts(drafts: LeadDraft[]) {
  const byUrl = new Map<string, LeadDraft>();

  for (const draft of drafts) {
    const current = byUrl.get(draft.url);
    if (!current || (draft.relevanceScore ?? 0) > (current.relevanceScore ?? 0)) {
      byUrl.set(draft.url, draft);
    }
  }

  return [...byUrl.values()];
}
