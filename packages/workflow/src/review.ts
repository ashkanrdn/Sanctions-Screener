import type { WorkflowStatus } from "./phases";
import { getWorkflowProgress, type WorkflowPhase } from "./phases";

export type ScreeningProfileSummary = {
  policyVersion: string;
  supportedJurisdictions: string[];
  categories: string[];
  matchingMode: string;
  riskBands: string[];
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
  const supportedJurisdictions = Array.isArray(input.policyConfig.supportedJurisdictions)
    ? input.policyConfig.supportedJurisdictions.map((item) => String(item))
    : ["GB", "US", "EU", "AE"];

  return {
    policyVersion: input.policyVersion,
    supportedJurisdictions,
    categories: [
      "Sanctions",
      "Watchlists",
      "Ownership / Control",
      "Adverse Media",
      "Source Gaps"
    ],
    matchingMode: "Deterministic match states with explainability",
    riskBands: [
      "Low: no blockers",
      "Medium: material gaps",
      "High: unresolved material risk",
      "Critical: confirmed hard-stop condition"
    ]
  };
}
