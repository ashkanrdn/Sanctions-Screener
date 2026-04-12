import type { TavilySearchResult } from "@aml-dd/connectors";

import { generateStructuredObjectWithFallback } from "./runtime";
import {
  type RegistryCandidate,
  type RegistryDiscoveryResult,
  registryDiscoveryResultSchema
} from "./types";

export async function findRegistry(input: {
  jurisdiction?: string;
  exactEntityQueries: string[];
  officialRegistryQueries: string[];
  searchResults: TavilySearchResult[];
}): Promise<RegistryDiscoveryResult> {
  return generateStructuredObjectWithFallback({
    system:
      "You are a due diligence registry-discovery agent. Identify the best official registry candidate and access mode from the provided search results.",
    prompt: JSON.stringify(input),
    schema: registryDiscoveryResultSchema,
    fallback: () => buildHeuristicRegistryDiscovery(input)
  });
}

export function buildHeuristicRegistryDiscovery(input: {
  jurisdiction?: string;
  searchResults: TavilySearchResult[];
}): RegistryDiscoveryResult {
  const candidates = input.searchResults
    .map((result) => mapResultToRegistryCandidate(result))
    .filter(Boolean) as RegistryCandidate[];
  const winningCandidates = candidates.filter(
    (candidate) => candidate.official && candidate.confidence >= 0.88
  );
  const best = winningCandidates[0] ?? candidates[0];

  return registryDiscoveryResultSchema.parse({
    officialRegistryUrl: best?.official ? best.registryUrl : undefined,
    accessMode: best?.accessMode ?? "unknown",
    incorporationJurisdiction: input.jurisdiction,
    fallbackUrls: candidates.slice(1, 4).map((candidate) => candidate.registryUrl),
    winningCandidates: best ? [best] : [],
    supportingSourceUrls: candidates.map((candidate) => candidate.registryUrl)
  });
}

function mapResultToRegistryCandidate(result: TavilySearchResult) {
  const sourceDomain = safeDomain(result.url);
  const text = `${result.title} ${result.content}`.toLowerCase();
  const official =
    sourceDomain.includes(".gov") ||
    sourceDomain.includes("companieshouse") ||
    sourceDomain.includes("sec.gov") ||
    sourceDomain.includes("registry") ||
    sourceDomain.includes("registries") ||
    sourceDomain.includes("gleif");

  if (!official && !text.includes("registry")) {
    return null;
  }

  return {
    name: result.title,
    registryUrl: result.url,
    sourceDomain,
    accessMode: inferAccessMode(text),
    confidence: Math.min(
      1,
      Number((official ? 0.92 : 0.72).toFixed(2))
    ),
    official,
    rationale: official
      ? "Registry-style result on an official or regulator-style domain."
      : "Fallback registry-style result."
  } satisfies RegistryCandidate;
}

function inferAccessMode(text: string) {
  if (text.includes("sign in") || text.includes("log in") || text.includes("account")) {
    return "account_required";
  }

  if (text.includes("blocked") || text.includes("unavailable")) {
    return "blocked";
  }

  return "public";
}

function safeDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
