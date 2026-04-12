import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  readdirSync,
  readFileSync
} from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

import type { Prisma, PrismaClient } from "@prisma/client";
import {
  ACTIVE_SCREENING_SOURCES,
  type SourceProfile
} from "@aml-dd/connectors";
import type { CaseSubject, MatchCandidate } from "@aml-dd/contracts";

type ScreeningEntityType = Extract<CaseSubject["entityType"], "person" | "organization">;
type MatchDb =
  | Pick<PrismaClient, "$executeRawUnsafe" | "$queryRawUnsafe">
  | Prisma.TransactionClient;

type RawOpenSanctionsRecord = {
  id: string;
  caption?: string;
  schema?: string;
  target?: boolean;
  properties?: Record<string, unknown>;
};

type NameMatchStrategy =
  | "official_name"
  | "derived_family_name_first"
  | "derived_token_omission"
  | "derived_family_name_first_token_omission";

type SearchRow = {
  entityId: string;
  entityType: ScreeningEntityType;
  normalizedName: string;
  aliasLabel: string;
  matchStrategy: NameMatchStrategy;
};

type TrigramRow = {
  entity_id: string;
  alias_label: string;
  normalized_name: string;
  match_strategy: NameMatchStrategy;
  score: number;
};

const SNAPSHOT_CACHE = new Map<string, Promise<OpenSanctionsSnapshot>>();
const CORPORATE_SUFFIXES = new Set([
  "co",
  "company",
  "corp",
  "corporation",
  "gmbh",
  "inc",
  "incorporated",
  "limited",
  "llc",
  "ltd",
  "ooo",
  "plc",
  "sa"
]);

export type IdentityVariant = {
  label: string;
  normalized: string;
};

export type OpenSanctionsEntity = {
  sourceListId: string;
  datasetKey: string;
  sourceEntityId: string;
  entityType: ScreeningEntityType;
  primaryName: string;
  searchableNames: string[];
  countries: string[];
  nationalities: string[];
  birthDates: string[];
  addresses: string[];
  registrationNumbers: string[];
  taxNumbers: string[];
  idNumbers: string[];
  passportNumbers: string[];
  programIds: string[];
  sanctionPrograms: string[];
  sourceUrls: string[];
};

export type OpenSanctionsSnapshot = {
  source: SourceProfile;
  version: string;
  updatedAt?: string;
  lastChange?: string;
  snapshotDir: string;
  manifestPath: string;
  contentHash: string;
  resources: Array<{
    name: string;
    checksum?: string;
    size?: number;
    url?: string;
  }>;
  entities: OpenSanctionsEntity[];
  searchRows: SearchRow[];
};

export type RetrievedSanctionsCandidate = {
  entity: OpenSanctionsEntity;
  matchedAlias: string;
  matchStrategy: NameMatchStrategy;
  score: number;
  variant: IdentityVariant;
};

export type CandidateAssessment = Pick<
  MatchCandidate,
  | "matchState"
  | "reasoningLevel"
  | "scores"
  | "matchedFields"
  | "conflictingFields"
  | "missingFields"
  | "assessmentSummary"
  | "recommendedAction"
>;

export async function loadActiveOfacSnapshots(
  fixturesRoot = resolveFixturesRoot()
): Promise<OpenSanctionsSnapshot[]> {
  return Promise.all(
    ACTIVE_SCREENING_SOURCES.map((source: SourceProfile) =>
      loadOpenSanctionsSnapshot(source, fixturesRoot)
    )
  );
}

export async function loadOpenSanctionsSnapshot(
  source: SourceProfile,
  fixturesRoot = resolveFixturesRoot()
): Promise<OpenSanctionsSnapshot> {
  const snapshotDir = resolveLatestSnapshotDir(source.datasetKey, fixturesRoot);
  const cacheKey = `${source.datasetKey}:${snapshotDir}`;
  const cached = SNAPSHOT_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const promise = loadSnapshotFromDisk(source, snapshotDir);
  SNAPSHOT_CACHE.set(cacheKey, promise);
  return promise;
}

export function buildIdentityVariants(subject: CaseSubject): IdentityVariant[] {
  const candidates = uniqueStrings([
    subject.displayName,
    subject.legalName,
    ...(subject.aliases ?? [])
  ]);

  return candidates
    .map((label) => ({
      label,
      normalized: normalizeSearchText(label, subject.entityType)
    }))
    .filter((variant, index, items) => {
      if (!variant.normalized) {
        return false;
      }

      return (
        items.findIndex(
          (candidate) => candidate.normalized === variant.normalized
        ) === index
      );
    });
}

export async function retrieveSanctionsCandidates(
  db: MatchDb,
  snapshot: OpenSanctionsSnapshot,
  subject: CaseSubject,
  variants: IdentityVariant[],
  options: {
    threshold?: number;
    limitPerVariant?: number;
  } = {}
): Promise<RetrievedSanctionsCandidate[]> {
  await db.$executeRawUnsafe("CREATE EXTENSION IF NOT EXISTS pg_trgm");

  const entityType = normalizeEntityType(subject.entityType);
  const searchRows = snapshot.searchRows.filter((row) => row.entityType === entityType);
  if (searchRows.length === 0 || variants.length === 0) {
    return [];
  }

  const entityIds = searchRows.map((row) => row.entityId);
  const normalizedNames = searchRows.map((row) => row.normalizedName);
  const aliasLabels = searchRows.map((row) => row.aliasLabel);
  const matchStrategies = searchRows.map((row) => row.matchStrategy);
  const entityById = new Map(snapshot.entities.map((entity) => [entity.sourceEntityId, entity]));

  const threshold = options.threshold ?? (entityType === "person" ? 0.84 : 0.8);
  const limitPerVariant = options.limitPerVariant ?? 12;
  const bestByEntity = new Map<string, RetrievedSanctionsCandidate>();

  for (const variant of variants) {
    const rows = await db.$queryRawUnsafe<TrigramRow[]>(
      `
        WITH candidate_aliases AS (
          SELECT *
          FROM unnest(
            $1::text[],
            $2::text[],
            $3::text[],
            $4::text[]
          ) AS alias(entity_id, normalized_name, alias_label, match_strategy)
        ),
        scored AS (
          SELECT
            entity_id,
            alias_label,
            normalized_name,
            match_strategy,
            GREATEST(
              similarity(normalized_name, $5::text),
              word_similarity(normalized_name, $5::text)
            ) AS score
          FROM candidate_aliases
        ),
        filtered AS (
          SELECT DISTINCT ON (entity_id)
            entity_id,
            alias_label,
            normalized_name,
            match_strategy,
            score
          FROM scored
          WHERE score >= $6
          ORDER BY entity_id, score DESC, alias_label ASC
        )
        SELECT entity_id, alias_label, normalized_name, match_strategy, score
        FROM filtered
        ORDER BY score DESC, entity_id ASC
        LIMIT $7
      `,
      entityIds,
      normalizedNames,
      aliasLabels,
      matchStrategies,
      variant.normalized,
      threshold,
      limitPerVariant
    );

    for (const row of rows) {
      const entity = entityById.get(row.entity_id);
      if (!entity) {
        continue;
      }

      const score = capScoreForMatchStrategy(Number(row.score), row.match_strategy);
      if (score < threshold) {
        continue;
      }

      const candidate: RetrievedSanctionsCandidate = {
        entity,
        matchedAlias: row.alias_label,
        matchStrategy: row.match_strategy,
        score,
        variant
      };
      const current = bestByEntity.get(entity.sourceEntityId);

      if (!current || candidate.score > current.score) {
        bestByEntity.set(entity.sourceEntityId, candidate);
      }
    }
  }

  return [...bestByEntity.values()].sort((left, right) => right.score - left.score);
}

export function assessSanctionsCandidate(input: {
  subject: CaseSubject;
  candidate: RetrievedSanctionsCandidate;
}): CandidateAssessment {
  const { subject, candidate } = input;
  const entity = candidate.entity;
  const variant = candidate.variant;
  const matchedFields: Record<string, unknown> = {
    name: {
      queryVariant: variant.label,
      matchedAlias: candidate.matchedAlias,
      sourceName: entity.primaryName,
      matchStrategy: candidate.matchStrategy
    }
  };
  const conflictingFields: Record<string, unknown> = {};
  const missingFields = new Set<string>();

  const subjectIdentifiers = collectSubjectIdentifiers(subject);
  const entityIdentifiers = collectEntityIdentifiers(entity);
  const matchedIdentifiers = intersectValues(
    subjectIdentifiers.normalized,
    entityIdentifiers.normalized
  );
  const subjectDob = normalizeDateToken(subject.dateOfBirth);
  const matchedDob =
    subjectDob && entity.birthDates.includes(subjectDob) ? subjectDob : undefined;
  const subjectJurisdiction = normalizeCountryCode(subject.jurisdiction);
  const jurisdictionMatched = Boolean(
    subjectJurisdiction &&
      (entity.countries.includes(subjectJurisdiction) ||
        entity.nationalities.includes(subjectJurisdiction))
  );
  const exactName =
    normalizeSearchText(candidate.matchedAlias, subject.entityType) === variant.normalized;
  const partialDerivedMatch =
    candidate.matchStrategy === "derived_token_omission" ||
    candidate.matchStrategy === "derived_family_name_first_token_omission";
  const reorderedDerivedMatch =
    candidate.matchStrategy === "derived_family_name_first";
  const highConvictionNameMatch =
    exactName || candidate.score >= 0.9 || candidate.matchStrategy !== "official_name";

  if (matchedIdentifiers.length > 0) {
    matchedFields.identifiers = matchedIdentifiers;
  } else if (subjectIdentifiers.raw.length > 0 && entityIdentifiers.raw.length > 0) {
    conflictingFields.identifiers = {
      subject: subjectIdentifiers.raw,
      source: entityIdentifiers.raw.slice(0, 5)
    };
  }

  if (matchedDob) {
    matchedFields.dateOfBirth = matchedDob;
  } else if (subjectDob && entity.birthDates.length > 0) {
    conflictingFields.dateOfBirth = {
      subject: subjectDob,
      source: entity.birthDates.slice(0, 3)
    };
  } else if (!subjectDob && entity.birthDates.length > 0 && subject.entityType === "person") {
    missingFields.add("dateOfBirth");
  }

  if (jurisdictionMatched && subjectJurisdiction) {
    matchedFields.jurisdiction = subjectJurisdiction.toUpperCase();
  } else if (
    subjectJurisdiction &&
    entity.countries.length > 0 &&
    subject.entityType === "organization"
  ) {
    conflictingFields.jurisdiction = {
      subject: subjectJurisdiction.toUpperCase(),
      source: entity.countries.map((value) => value.toUpperCase()).slice(0, 3)
    };
  }

  if (
    subject.entityType === "organization" &&
    !subject.registrationNumber &&
    !subject.lei &&
    entityIdentifiers.raw.length > 0
  ) {
    missingFields.add("registrationNumber");
  }

  if (
    subject.entityType === "person" &&
    !subject.jurisdiction &&
    entity.nationalities.length > 0
  ) {
    missingFields.add("nationality");
  }

  const hasIdentifierConflict = "identifiers" in conflictingFields;
  const hasDobConflict = "dateOfBirth" in conflictingFields;
  const hasStrongConflict = hasIdentifierConflict || hasDobConflict;
  const identifierScore = matchedIdentifiers.length > 0 || matchedDob ? 1 : 0;
  const corroborationScore = jurisdictionMatched ? 0.75 : 0;
  const overall = clampScore(
    candidate.score * 0.75 + identifierScore * 0.2 + corroborationScore * 0.05
  );

  if (hasStrongConflict && highConvictionNameMatch) {
    return {
      matchState: "no_hit",
      reasoningLevel: "conflict_found",
      scores: {
        overall,
        name: roundScore(candidate.score),
        dob: matchedDob ? 1 : 0,
        nationality: jurisdictionMatched ? 1 : 0,
        identifiers: matchedIdentifiers.length > 0 ? 1 : 0
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "High-name-similarity candidate rejected because structured identifiers conflict.",
      recommendedAction: "dismiss_candidate"
    };
  }

  if (matchedIdentifiers.length > 0 || matchedDob) {
    return {
      matchState: "confirmed_hit",
      reasoningLevel:
        matchedIdentifiers.length > 0
          ? "exact_identifier"
          : "strong_biographical_corroboration",
      scores: {
        overall,
        name: roundScore(candidate.score),
        dob: matchedDob ? 1 : 0,
        nationality: jurisdictionMatched ? 1 : 0,
        identifiers: matchedIdentifiers.length > 0 ? 1 : 0
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "OFAC candidate confirmed by an exact structured identifier or corroborating date of birth.",
      recommendedAction: "accept_hit"
    };
  }

  if (exactName && jurisdictionMatched) {
    return {
      matchState: "possible_hit",
      reasoningLevel: "official_alias_match",
      scores: {
        overall,
        name: roundScore(candidate.score),
        nationality: 1
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "Exact OFAC name match with jurisdiction or nationality corroboration. Analyst review is required.",
      recommendedAction: "analyst_review"
    };
  }

  if (exactName && missingFields.size > 0) {
    return {
      matchState: "inconclusive",
      reasoningLevel: "insufficient_data",
      scores: {
        overall,
        name: roundScore(candidate.score)
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "Exact OFAC name match found, but confirming identifiers are missing from the case input.",
      recommendedAction: "gather_more_identifiers"
    };
  }

  if (reorderedDerivedMatch) {
    return {
      matchState: "possible_hit",
      reasoningLevel: "alias_compatible",
      scores: {
        overall,
        name: roundScore(candidate.score),
        nationality: jurisdictionMatched ? 1 : 0
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "High-conviction reordered person-name match found. Analyst review is required before clearance.",
      recommendedAction: "analyst_review"
    };
  }

  if (partialDerivedMatch && jurisdictionMatched) {
    return {
      matchState: "possible_hit",
      reasoningLevel: "alias_compatible",
      scores: {
        overall,
        name: roundScore(candidate.score),
        nationality: 1
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "High-conviction partial person-name match found with jurisdiction corroboration. Analyst review is required.",
      recommendedAction: "analyst_review"
    };
  }

  if (partialDerivedMatch) {
    return {
      matchState: "inconclusive",
      reasoningLevel: "fuzzy_name_only",
      scores: {
        overall,
        name: roundScore(candidate.score),
        nationality: jurisdictionMatched ? 1 : 0
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "High-conviction partial person-name match found, but at least one official name token is missing. Gather more identifiers before clearing.",
      recommendedAction: "gather_more_identifiers"
    };
  }

  if (exactName || candidate.score >= 0.92) {
    return {
      matchState: "possible_hit",
      reasoningLevel: exactName ? "official_alias_match" : "alias_compatible",
      scores: {
        overall,
        name: roundScore(candidate.score),
        nationality: jurisdictionMatched ? 1 : 0
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "Strong OFAC name similarity requires analyst review before the candidate can be cleared.",
      recommendedAction: "analyst_review"
    };
  }

  if (candidate.score >= 0.86) {
    return {
      matchState: "inconclusive",
      reasoningLevel: "fuzzy_name_only",
      scores: {
        overall,
        name: roundScore(candidate.score)
      },
      matchedFields,
      conflictingFields,
      missingFields: [...missingFields],
      assessmentSummary:
        "Fuzzy name-only overlap found without enough corroboration to confirm or dismiss.",
      recommendedAction: "gather_more_identifiers"
    };
  }

  return {
    matchState: "no_hit",
    reasoningLevel: "fuzzy_name_only",
    scores: {
      overall,
      name: roundScore(candidate.score)
    },
    matchedFields,
    conflictingFields,
    missingFields: [...missingFields],
    assessmentSummary: "Similarity stayed below the review threshold.",
    recommendedAction: "dismiss_candidate"
  };
}

export function summarizeSnapshotVersions(
  snapshots: OpenSanctionsSnapshot[]
): Array<{ sourceListId: string; version: string }> {
  return snapshots.map((snapshot) => ({
    sourceListId: snapshot.source.id,
    version: snapshot.version
  }));
}

export function resolveFixturesRoot(startDir = process.cwd()): string {
  const repoRoot = resolveRepoRoot(startDir);
  return join(repoRoot, "fixtures");
}

async function loadSnapshotFromDisk(
  source: SourceProfile,
  snapshotDir: string
): Promise<OpenSanctionsSnapshot> {
  const manifestPath = join(snapshotDir, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    version: string;
    updated_at?: string;
    last_change?: string;
    resources?: Record<
      string,
      {
        checksum?: string;
        size?: number;
        url?: string;
      }
    >;
  };
  const targetsPath = join(snapshotDir, "targets.nested.json");
  const entities = await parseTargetsNested(targetsPath, source);

  return {
    source,
    version: manifest.version,
    updatedAt: manifest.updated_at,
    lastChange: manifest.last_change,
    snapshotDir,
    manifestPath,
    contentHash: buildContentHash(manifest.resources ?? {}),
    resources: Object.entries(manifest.resources ?? {}).map(([name, value]) => ({
      name,
      checksum: value.checksum,
      size: value.size,
      url: value.url
    })),
    searchRows: buildSearchRows(entities),
    entities
  };
}

async function parseTargetsNested(
  filePath: string,
  source: SourceProfile
): Promise<OpenSanctionsEntity[]> {
  const entities: OpenSanctionsEntity[] = [];
  const stream = createReadStream(filePath, { encoding: "utf8" });
  const reader = createInterface({
    input: stream,
    crlfDelay: Infinity
  });

  for await (const line of reader) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const raw = JSON.parse(trimmed) as RawOpenSanctionsRecord;
    if (!raw.target) {
      continue;
    }

    const entityType = mapSchemaToEntityType(raw.schema);
    if (!entityType) {
      continue;
    }

    const properties = raw.properties ?? {};
    const searchableNames = uniqueStrings([
      raw.caption,
      ...readStringValues(properties, "name"),
      ...readStringValues(properties, "alias"),
      ...readStringValues(properties, "weakAlias"),
      ...readStringValues(properties, "previousName")
    ]);

    if (searchableNames.length === 0) {
      continue;
    }

    const sanctions = Array.isArray(properties.sanctions)
      ? properties.sanctions
      : [];

    entities.push({
      sourceListId: source.id,
      datasetKey: source.datasetKey,
      sourceEntityId: raw.id,
      entityType,
      primaryName: searchableNames[0] ?? raw.id,
      searchableNames,
      countries: uniqueStrings(readStringValues(properties, "country")).map(
        normalizeCountryCode
      ),
      nationalities: uniqueStrings(
        readStringValues(properties, "nationality")
      ).map(normalizeCountryCode),
      birthDates: uniqueStrings(readStringValues(properties, "birthDate"))
        .map(normalizeDateToken)
        .filter(Boolean) as string[],
      addresses: uniqueStrings(readStringValues(properties, "address")),
      registrationNumbers: uniqueStrings(
        readStringValues(properties, "registrationNumber")
      ),
      taxNumbers: uniqueStrings(readStringValues(properties, "taxNumber")),
      idNumbers: uniqueStrings(readStringValues(properties, "idNumber")),
      passportNumbers: uniqueStrings(
        readStringValues(properties, "passportNumber")
      ),
      programIds: uniqueStrings([
        ...readStringValues(properties, "programId"),
        ...sanctions.flatMap((value) =>
          readStringValues(readNestedProperties(value), "programId")
        )
      ]),
      sanctionPrograms: uniqueStrings([
        ...sanctions.flatMap((value) => {
          const properties = readNestedProperties(value);
          return [
            readString(value, "caption"),
            ...readStringValues(properties, "program"),
            ...readStringValues(properties, "reason")
          ];
        })
      ]),
      sourceUrls: uniqueStrings([
        ...readStringValues(properties, "sourceUrl"),
        ...sanctions.flatMap((value) =>
          readStringValues(readNestedProperties(value), "sourceUrl")
        )
      ])
    });
  }

  return entities;
}

function buildSearchRows(entities: OpenSanctionsEntity[]): SearchRow[] {
  return entities.flatMap((entity) => {
    const rows = new Map<string, SearchRow>();

    for (const aliasLabel of uniqueStrings(entity.searchableNames)) {
      const normalizedName = normalizeSearchText(aliasLabel, entity.entityType);
      if (!normalizedName) {
        continue;
      }

      const officialRow: SearchRow = {
        entityId: entity.sourceEntityId,
        entityType: entity.entityType,
        normalizedName,
        aliasLabel,
        matchStrategy: "official_name"
      };
      rows.set(buildSearchRowKey(officialRow), officialRow);

      if (entity.entityType !== "person") {
        continue;
      }

      for (const signature of buildDerivedPersonSearchRows(normalizedName)) {
        const row: SearchRow = {
          entityId: entity.sourceEntityId,
          entityType: entity.entityType,
          normalizedName: signature.normalizedName,
          aliasLabel,
          matchStrategy: signature.matchStrategy
        };
        rows.set(buildSearchRowKey(row), row);
      }
    }

    return [...rows.values()];
  });
}

function buildContentHash(
  resources: Record<string, { checksum?: string }>
): string {
  const hash = createHash("sha1");

  for (const [name, value] of Object.entries(resources).sort(([left], [right]) =>
    left.localeCompare(right)
  )) {
    hash.update(name);
    hash.update(":");
    hash.update(value.checksum ?? "");
    hash.update("|");
  }

  return hash.digest("hex");
}

function resolveLatestSnapshotDir(
  datasetKey: string,
  fixturesRoot: string
): string {
  const datasetDir = join(fixturesRoot, "opensanctions", datasetKey);
  if (!existsSync(datasetDir)) {
    throw new Error(`Missing OpenSanctions dataset directory: ${datasetDir}`);
  }

  const versions = readdirSync(datasetDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse();

  for (const version of versions) {
    const snapshotDir = join(datasetDir, version);
    if (existsSync(join(snapshotDir, "manifest.json"))) {
      return snapshotDir;
    }
  }

  throw new Error(`No snapshot manifest found for dataset ${datasetKey}.`);
}

function resolveRepoRoot(startDir: string): string {
  let current = resolve(startDir);

  while (true) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) {
      return current;
    }

    const parent = resolve(current, "..");
    if (parent === current) {
      break;
    }

    current = parent;
  }

  throw new Error("Could not resolve repository root.");
}

function normalizeSearchText(
  value: string,
  entityType: CaseSubject["entityType"]
): string {
  const lowered = value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");

  if (entityType !== "organization") {
    return lowered;
  }

  const tokens = lowered.split(" ").filter(Boolean);
  while (tokens.length > 1) {
    const last = tokens.at(-1);
    if (!last || !CORPORATE_SUFFIXES.has(last)) {
      break;
    }

    tokens.pop();
  }

  return tokens.join(" ");
}

function buildSearchRowKey(row: SearchRow): string {
  return [
    row.entityId,
    row.entityType,
    row.normalizedName,
    row.aliasLabel,
    row.matchStrategy
  ].join("|");
}

function buildDerivedPersonSearchRows(
  normalizedName: string
): Array<{ normalizedName: string; matchStrategy: NameMatchStrategy }> {
  const tokens = normalizedName.split(" ").filter(Boolean);
  if (tokens.length < 2 || tokens.length > 4) {
    return [];
  }

  const derived = new Map<string, { normalizedName: string; matchStrategy: NameMatchStrategy }>();
  const familyNameFirst = [tokens.at(-1), ...tokens.slice(0, -1)]
    .filter(Boolean)
    .join(" ");

  if (familyNameFirst && familyNameFirst !== normalizedName) {
    derived.set(`derived_family_name_first|${familyNameFirst}`, {
      normalizedName: familyNameFirst,
      matchStrategy: "derived_family_name_first"
    });
  }

  if (tokens.length >= 3) {
    for (const omitted of buildTokenOmissionVariants(tokens)) {
      if (omitted !== normalizedName) {
        derived.set(`derived_token_omission|${omitted}`, {
          normalizedName: omitted,
          matchStrategy: "derived_token_omission"
        });
      }
    }

    const familyNameFirstTokens = familyNameFirst.split(" ").filter(Boolean);
    for (const omitted of buildTokenOmissionVariants(familyNameFirstTokens)) {
      if (omitted !== normalizedName && omitted !== familyNameFirst) {
        derived.set(`derived_family_name_first_token_omission|${omitted}`, {
          normalizedName: omitted,
          matchStrategy: "derived_family_name_first_token_omission"
        });
      }
    }
  }

  return [...derived.values()];
}

function buildTokenOmissionVariants(tokens: string[]): string[] {
  if (tokens.length < 3) {
    return [];
  }

  return tokens.map((_, omittedIndex) =>
    tokens.filter((_, index) => index !== omittedIndex).join(" ")
  );
}

function capScoreForMatchStrategy(
  score: number,
  matchStrategy: NameMatchStrategy
): number {
  switch (matchStrategy) {
    case "derived_family_name_first":
      return clampScore(Math.min(score, 0.96));
    case "derived_token_omission":
      return clampScore(Math.min(score, 0.89));
    case "derived_family_name_first_token_omission":
      return clampScore(Math.min(score, 0.88));
    case "official_name":
    default:
      return clampScore(score);
  }
}

function normalizeEntityType(
  entityType: CaseSubject["entityType"]
): ScreeningEntityType {
  return entityType === "person" ? "person" : "organization";
}

function mapSchemaToEntityType(
  schema: string | undefined
): ScreeningEntityType | null {
  if (schema === "Person") {
    return "person";
  }

  // OpenSanctions frequently emits companies and structured business records
  // as LegalEntity rather than Organization. Treat them as organizations for
  // screening so dormant source activation does not silently drop them.
  if (schema === "Organization" || schema === "LegalEntity") {
    return "organization";
  }

  return null;
}

function collectSubjectIdentifiers(subject: CaseSubject): {
  raw: string[];
  normalized: string[];
} {
  const raw = uniqueStrings([subject.registrationNumber, subject.lei]);
  return {
    raw,
    normalized: raw.map(normalizeIdentifier)
  };
}

function collectEntityIdentifiers(entity: OpenSanctionsEntity): {
  raw: string[];
  normalized: string[];
} {
  const raw = uniqueStrings([
    ...entity.registrationNumbers,
    ...entity.taxNumbers,
    ...entity.idNumbers,
    ...entity.passportNumbers
  ]);
  return {
    raw,
    normalized: raw.map(normalizeIdentifier)
  };
}

function normalizeIdentifier(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, "").toUpperCase();
}

function normalizeDateToken(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  if (/^\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  return trimmed.slice(0, 10);
}

function normalizeCountryCode(value: string | undefined): string {
  return String(value ?? "").trim().toLowerCase();
}

function readNestedProperties(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const properties = (value as Record<string, unknown>).properties;
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
    return {};
  }

  return properties as Record<string, unknown>;
}

function readStringValues(
  properties: Record<string, unknown>,
  key: string
): string[] {
  const value = properties[key];
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (typeof item === "string" || typeof item === "number") {
      return [String(item)];
    }

    return [];
  });
}

function readString(value: unknown, key: string): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const found = (value as Record<string, unknown>)[key];
  return typeof found === "string" ? found : undefined;
}

function uniqueStrings(values: Array<string | undefined>): string[] {
  return [...new Set(values.map((value) => value?.trim()).filter(Boolean) as string[])];
}

function intersectValues(left: string[], right: string[]): string[] {
  const rightSet = new Set(right);
  return [...new Set(left.filter((value) => rightSet.has(value)))];
}

function clampScore(value: number): number {
  return roundScore(Math.min(1, Math.max(0, value)));
}

function roundScore(value: number): number {
  return Number(value.toFixed(3));
}
