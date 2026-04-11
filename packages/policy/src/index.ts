import policyV1Json from "./config/ofac-demo-policy.v1.json";
import policyV2Json from "./config/ofac-demo-policy.v2.json";
import policyV3Json from "./config/ofac-demo-policy.v3.json";

import {
  getSourceProfile,
  SANCTIONS_SOURCES,
  type SourceProfile
} from "@aml-dd/connectors";
import type { MatchCandidate, SourceCoverage } from "@aml-dd/contracts";

export type ScreeningPolicyConfig = {
  id: string;
  version: string;
  name: string;
  scopeLabel: string;
  supportedJurisdictions: string[];
  activeSourceIds: string[];
  dormantSourceIds: string[];
  matchingMode: string;
  riskBands: string[];
  lowRiskRequiresCompleteCoverage: boolean;
  sourceRiskBands?: Record<string, "critical" | "high">;
  futureExpansionNote?: string;
};

export type RiskEvaluationResult = {
  rating: "low" | "high" | "critical" | "incomplete";
  rationale: string;
  ruleId: string;
};

const policyConfigs = [
  policyV1Json as ScreeningPolicyConfig,
  policyV2Json as ScreeningPolicyConfig,
  policyV3Json as ScreeningPolicyConfig
] as const;
const policyConfigByVersion = new Map(
  policyConfigs.map((policy) => [policy.version, policy])
);
const defaultPolicy = policyV2Json as ScreeningPolicyConfig;

export const DEFAULT_POLICY_VERSION = defaultPolicy.version;
export const DEFAULT_POLICY_ID = defaultPolicy.id;

export function getPolicyConfig(version = DEFAULT_POLICY_VERSION): ScreeningPolicyConfig {
  const config = policyConfigByVersion.get(version);
  if (!config) {
    throw new Error(`Unknown policy version: ${version}`);
  }

  return config;
}

export function listPolicyConfigs(): ScreeningPolicyConfig[] {
  return [...policyConfigs];
}

export function listAvailableDormantSources(
  policyConfig: ScreeningPolicyConfig = defaultPolicy
): SourceProfile[] {
  return policyConfig.dormantSourceIds
    .map((sourceId) => getSourceProfile(sourceId))
    .filter(Boolean) as SourceProfile[];
}

export function resolveActiveSources(
  policyConfig: Pick<ScreeningPolicyConfig, "activeSourceIds">
): SourceProfile[] {
  return policyConfig.activeSourceIds
    .map((sourceId) => getSourceProfile(sourceId))
    .filter(Boolean) as SourceProfile[];
}

export function resolveScreeningScope(input?: {
  activeSourceIds?: unknown;
  supportedJurisdictions?: unknown;
  matchingMode?: unknown;
  riskBands?: unknown;
  scopeLabel?: unknown;
  dormantSourceIds?: unknown;
  lowRiskRequiresCompleteCoverage?: unknown;
  sourceRiskBands?: unknown;
  futureExpansionNote?: unknown;
}): ScreeningPolicyConfig {
  const base = defaultPolicy;

  return {
    ...base,
    activeSourceIds: toStringArray(input?.activeSourceIds) ?? base.activeSourceIds,
    supportedJurisdictions:
      toStringArray(input?.supportedJurisdictions) ?? base.supportedJurisdictions,
    matchingMode:
      typeof input?.matchingMode === "string"
        ? input.matchingMode
        : base.matchingMode,
    riskBands: toStringArray(input?.riskBands) ?? base.riskBands,
    scopeLabel:
      typeof input?.scopeLabel === "string" ? input.scopeLabel : base.scopeLabel,
    dormantSourceIds:
      toStringArray(input?.dormantSourceIds) ?? base.dormantSourceIds,
    lowRiskRequiresCompleteCoverage:
      typeof input?.lowRiskRequiresCompleteCoverage === "boolean"
        ? input.lowRiskRequiresCompleteCoverage
        : base.lowRiskRequiresCompleteCoverage,
    sourceRiskBands: toSourceRiskBands(input?.sourceRiskBands) ?? base.sourceRiskBands,
    futureExpansionNote:
      typeof input?.futureExpansionNote === "string"
        ? input.futureExpansionNote
        : base.futureExpansionNote
  };
}

export function evaluateAvailableDataRisk(input: {
  policyConfig: Pick<
    ScreeningPolicyConfig,
    | "activeSourceIds"
    | "scopeLabel"
    | "lowRiskRequiresCompleteCoverage"
    | "sourceRiskBands"
  >;
  candidates: Array<Pick<MatchCandidate, "sourceListId" | "matchState">>;
  coverageRows: Array<
    Pick<SourceCoverage, "sourceDefinitionId" | "coverageState">
  >;
}): RiskEvaluationResult {
  const activeSources = resolveActiveSources(input.policyConfig);
  const coverageBySource = new Map(
    input.coverageRows.map((coverage) => [coverage.sourceDefinitionId, coverage])
  );
  const hasCoverageGap = activeSources.some((source) => {
    const coverage = coverageBySource.get(source.id);
    return (
      !coverage ||
      (input.policyConfig.lowRiskRequiresCompleteCoverage &&
        !["searched_no_result", "found_result"].includes(coverage.coverageState))
    );
  });
  const sourceRiskBands = input.policyConfig.sourceRiskBands ?? {};
  const confirmedHits = input.candidates.filter(
    (candidate) => candidate.matchState === "confirmed_hit"
  );
  const hasCritical = confirmedHits.some(
    (candidate) => sourceRiskBands[candidate.sourceListId] === "critical"
  );
  const hasHighConfirmedHit = confirmedHits.some(
    (candidate) => (sourceRiskBands[candidate.sourceListId] ?? "high") === "high"
  );
  const hasHigh =
    hasHighConfirmedHit ||
    input.candidates.some(
      (candidate) =>
        candidate.matchState === "possible_hit" ||
        candidate.matchState === "inconclusive"
    );

  if (hasCritical) {
    return {
      rating: "critical",
      rationale: `${input.policyConfig.scopeLabel}: confirmed SDN evidence is present.`,
      ruleId: "available-data-policy.critical"
    };
  }

  if (hasHigh) {
    return {
      rating: "high",
      rationale:
        `${input.policyConfig.scopeLabel}: confirmed non-SDN evidence or unresolved candidate requires review.`,
      ruleId: "available-data-policy.high"
    };
  }

  if (hasCoverageGap) {
    return {
      rating: "incomplete",
      rationale:
        `${input.policyConfig.scopeLabel}: one or more active sources did not complete successfully.`,
      ruleId: "available-data-policy.incomplete"
    };
  }

  return {
    rating: "low",
    rationale:
      `${input.policyConfig.scopeLabel}: active sources were searched successfully and no material candidates remain.`,
    ruleId: "available-data-policy.low"
  };
}

export function buildSeedPolicyRecord(
  policyConfig: ScreeningPolicyConfig = defaultPolicy
) {
  return {
    id: policyConfig.id,
    version: policyConfig.version,
    name: policyConfig.name,
    config: policyConfig
  };
}

export function buildSeedPolicyRecords() {
  return policyConfigs.map((policyConfig) => buildSeedPolicyRecord(policyConfig));
}

export function listAvailableSources() {
  return SANCTIONS_SOURCES;
}

function toStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.map((item) => String(item));
}

function toSourceRiskBands(
  value: unknown
): Record<string, "critical" | "high"> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const parsed = Object.entries(value as Record<string, unknown>).flatMap(([key, riskBand]) =>
    riskBand === "critical" || riskBand === "high" ? [[key, riskBand] as const] : []
  );

  return parsed.length > 0 ? Object.fromEntries(parsed) : undefined;
}
