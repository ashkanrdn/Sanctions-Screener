import { generateStructuredObjectWithFallback } from "./runtime";
import {
  type SearchPlan,
  type SearchPlannerInput,
  searchPlanSchema,
  searchPlannerInputSchema
} from "./types";

const NEGATIVE_NEWS_TERMS = [
  "sanctions",
  "fraud",
  "corruption",
  "bribery",
  "lawsuit",
  "court",
  "money laundering"
];

const RELATED_PARTY_TERMS = [
  "director",
  "owner",
  "shareholder",
  "beneficial owner",
  "linked person"
];

export async function planSearches(input: SearchPlannerInput): Promise<SearchPlan> {
  const parsed = searchPlannerInputSchema.parse(input);

  return generateStructuredObjectWithFallback({
    system:
      "You are a due diligence search-planning agent. Return only structured query packs. Do not create findings or conclusions.",
    prompt: [
      `Subject name: ${parsed.subjectName}`,
      `Legal name: ${parsed.legalName ?? "n/a"}`,
      `Aliases: ${parsed.aliases.join(", ") || "n/a"}`,
      `Entity type: ${parsed.entityType}`,
      `Jurisdiction: ${parsed.jurisdiction ?? "n/a"}`,
      `Date of birth: ${parsed.dateOfBirth ?? "n/a"}`,
      `Registration number: ${parsed.registrationNumber ?? "n/a"}`,
      `Website: ${parsed.website ?? "n/a"}`,
      `Time window years: ${parsed.timeWindowYears}`
    ].join("\n"),
    schema: searchPlanSchema,
    fallback: () => buildHeuristicSearchPlan(parsed)
  });
}

export function buildHeuristicSearchPlan(input: SearchPlannerInput): SearchPlan {
  const baseNames = uniqueStrings([
    input.subjectName,
    input.legalName ?? "",
    ...input.aliases
  ]);
  const extraSearchVariants = uniqueStrings([
    ...baseNames,
    ...baseNames.map(stripCorporateSuffixes)
  ]).filter((value) => value.length > 1);
  const exactEntityQueries = extraSearchVariants.map((variant) =>
    buildEntityQuery(variant, input)
  );
  const negativeNewsQueries = extraSearchVariants.flatMap((variant) =>
    NEGATIVE_NEWS_TERMS.map((term) => buildNewsQuery(variant, input, term))
  );
  const officialRegistryQueries = extraSearchVariants.map((variant) =>
    buildRegistryQuery(variant, input)
  );
  const keyPersonQueries = extraSearchVariants.flatMap((variant) =>
    RELATED_PARTY_TERMS.map((term) => `"${variant}" ${term}`)
  );
  const relatedPartyQueries = extraSearchVariants.flatMap((variant) =>
    RELATED_PARTY_TERMS.map((term) => buildRelatedPartyQuery(variant, input, term))
  );

  return searchPlanSchema.parse({
    extraSearchVariants,
    negativeNewsQueries,
    exactEntityQueries,
    jurisdictionHints: uniqueStrings([
      input.jurisdiction ?? "",
      websiteHost(input.website)
    ]),
    officialRegistryQueries,
    keyPersonQueries,
    relatedPartyQueries
  });
}

function buildEntityQuery(variant: string, input: SearchPlannerInput) {
  const fragments = [`"${variant}"`];

  if (input.jurisdiction) {
    fragments.push(input.jurisdiction);
  }
  if (input.registrationNumber) {
    fragments.push(input.registrationNumber);
  }
  if (input.website) {
    fragments.push(websiteHost(input.website));
  }

  return fragments.join(" ");
}

function buildNewsQuery(
  variant: string,
  input: SearchPlannerInput,
  term: string
) {
  const sinceYear = currentYear() - input.timeWindowYears;
  const fragments = [`"${variant}"`, term, `since ${sinceYear}`];

  if (input.jurisdiction) {
    fragments.push(input.jurisdiction);
  }

  return fragments.join(" ");
}

function buildRegistryQuery(variant: string, input: SearchPlannerInput) {
  const fragments = [`"${variant}"`, "official registry"];

  if (input.jurisdiction) {
    fragments.push(input.jurisdiction);
  }

  return fragments.join(" ");
}

function buildRelatedPartyQuery(
  variant: string,
  input: SearchPlannerInput,
  term: string
) {
  const fragments = [`"${variant}"`, term];

  if (input.jurisdiction) {
    fragments.push(input.jurisdiction);
  }

  return fragments.join(" ");
}

function stripCorporateSuffixes(value: string) {
  return value
    .replace(/\b(ltd|limited|llc|inc|corp|corporation|company|co)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function websiteHost(website?: string) {
  if (!website) {
    return "";
  }

  try {
    return new URL(website).hostname.replace(/^www\./, "");
  } catch {
    return website.replace(/^https?:\/\//, "").replace(/^www\./, "");
  }
}

function uniqueStrings(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function currentYear() {
  return new Date().getUTCFullYear();
}
