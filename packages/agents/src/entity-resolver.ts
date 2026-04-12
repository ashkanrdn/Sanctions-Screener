import type { TavilySearchResult } from "@aml-dd/connectors";
import { caseSubjectEntityTypeSchema } from "@aml-dd/contracts";

import { generateStructuredObjectWithFallback } from "./runtime";
import {
  type EntityResolutionCandidate,
  type EntityResolutionHypothesis,
  entityResolutionHypothesisSchema
} from "./types";

const entityTypeSchema = caseSubjectEntityTypeSchema.extract([
  "person",
  "organization"
]);

export async function resolveEntity(input: {
  subjectName: string;
  legalName?: string;
  entityType: "person" | "organization";
  jurisdiction?: string;
  registrationNumber?: string;
  website?: string;
  searchResults: TavilySearchResult[];
}): Promise<EntityResolutionHypothesis> {
  entityTypeSchema.parse(input.entityType);

  return generateStructuredObjectWithFallback({
    system:
      "You are a due diligence entity-resolution agent. Produce structured candidate hypotheses only. Do not invent facts that are not supported by the search results.",
    prompt: JSON.stringify(input),
    schema: entityResolutionHypothesisSchema,
    fallback: () => buildHeuristicEntityResolution(input)
  });
}

export function buildHeuristicEntityResolution(input: {
  subjectName: string;
  legalName?: string;
  entityType: "person" | "organization";
  jurisdiction?: string;
  registrationNumber?: string;
  website?: string;
  searchResults: TavilySearchResult[];
}): EntityResolutionHypothesis {
  const candidates = input.searchResults
    .map((result) => mapSearchResultToCandidate(result, input))
    .filter(Boolean) as EntityResolutionCandidate[];
  const bestScore = candidates[0]?.confidence ?? 0;
  const winningCandidates = candidates.filter(
    (candidate) => candidate.confidence === bestScore && bestScore >= 0.9
  );

  return entityResolutionHypothesisSchema.parse({
    bestLegalName: winningCandidates[0]?.legalName ?? input.legalName ?? input.subjectName,
    entityType: winningCandidates[0]?.entityType ?? input.entityType,
    incorporationJurisdiction:
      winningCandidates[0]?.incorporationJurisdiction ?? input.jurisdiction,
    confidence: bestScore,
    supportingSourceUrls: candidates.map((candidate) => candidate.sourceUrl),
    winningCandidates,
    additionalCandidates: candidates.filter(
      (candidate) => !winningCandidates.includes(candidate)
    )
  });
}

function mapSearchResultToCandidate(
  result: TavilySearchResult,
  input: {
    subjectName: string;
    legalName?: string;
    entityType: "person" | "organization";
    jurisdiction?: string;
    registrationNumber?: string;
    website?: string;
  }
) {
  const sourceDomain = safeDomain(result.url);
  const sourceText = `${result.title} ${result.content}`.toLowerCase();
  const exactName = normalize(input.legalName ?? input.subjectName);
  const hasExactName = sourceText.includes(exactName);
  const official = isOfficialSourceDomain(sourceDomain, input.website);
  const confidence =
    (hasExactName ? 0.72 : 0.45) +
    (official ? 0.2 : 0) +
    (input.registrationNumber && sourceText.includes(input.registrationNumber.toLowerCase())
      ? 0.08
      : 0);

  if (confidence < 0.55) {
    return null;
  }

  return {
    legalName: input.legalName ?? input.subjectName,
    entityType: input.entityType,
    incorporationJurisdiction: input.jurisdiction,
    sourceUrl: result.url,
    sourceDomain,
    confidence: Math.min(1, Number(confidence.toFixed(2))),
    website: input.website,
    registrationNumber:
      input.registrationNumber && sourceText.includes(input.registrationNumber.toLowerCase())
        ? input.registrationNumber
        : undefined,
    rationale: official
      ? "Exact-name result on an official or regulator-style domain."
      : "High-similarity web result that may identify the entity."
  } satisfies EntityResolutionCandidate;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function safeDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function isOfficialSourceDomain(sourceDomain: string, website?: string) {
  const officialFragments = [
    ".gov",
    ".gov.uk",
    "companieshouse",
    "sec.gov",
    "edgar",
    "gleif",
    "registry",
    "registries"
  ];

  if (officialFragments.some((fragment) => sourceDomain.includes(fragment))) {
    return true;
  }

  if (!website) {
    return false;
  }

  try {
    return sourceDomain === new URL(website).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
}
