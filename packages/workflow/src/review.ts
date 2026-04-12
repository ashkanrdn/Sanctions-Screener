import {
  listAvailableDormantSources,
  resolveActiveSources,
  resolveScreeningScope
} from "@aml-dd/policy";

import type { WorkflowStatus } from "./phases";
import { getWorkflowProgress, type WorkflowPhase } from "./phases";

export type ScreeningProfileSummary = {
  policyVersion: string;
  scopeLabel: string;
  supportedJurisdictions: string[];
  activeSources: Array<{
    id: string;
    name: string;
    jurisdiction: string;
  }>;
  dormantSources: Array<{
    id: string;
    name: string;
    jurisdiction: string;
  }>;
  categories: string[];
  matchingMode: string;
  riskBands: string[];
  futureExpansionNote?: string;
};

export function buildWorkflowHeader(input: {
  status: WorkflowStatus;
  currentPhase?: WorkflowPhase | null;
  riskRating?: string | null;
}) {
  const progress = getWorkflowProgress(input.currentPhase);
  const currentLabel = progress.phase?.label ?? "Not started";

  return {
    stageLabel: currentLabel,
    statusLabel: input.status.replaceAll("_", " "),
    riskLabel: input.riskRating ?? "incomplete",
    progress
  };
}

export function buildScreeningProfileSummary(input: {
  policyVersion: string;
  policyConfig: Record<string, unknown>;
}): ScreeningProfileSummary {
  const policyScope = resolveScreeningScope(input.policyConfig);
  const activeSources = resolveActiveSources(policyScope).map((source) => ({
    id: source.id,
    name: source.name,
    jurisdiction: source.jurisdiction
  }));

  return {
    policyVersion: input.policyVersion,
    scopeLabel: policyScope.scopeLabel,
    supportedJurisdictions: policyScope.supportedJurisdictions,
    activeSources,
    dormantSources: listAvailableDormantSources(policyScope)
      .map((source) => ({
        id: source.id,
        name: source.name,
        jurisdiction: source.jurisdiction
      })),
    categories: [
      "Sanctions",
      "Identity Ambiguity",
      "Source Gaps"
    ],
    matchingMode: policyScope.matchingMode,
    riskBands: policyScope.riskBands,
    futureExpansionNote: policyScope.futureExpansionNote
  };
}
