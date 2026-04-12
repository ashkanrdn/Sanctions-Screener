import type { Case } from "@aml-dd/contracts";

export const workflowPhaseKeys = [
  "identity_variant_preparation",
  "core_sanctions_screening",
  "registry_ownership_pass",
  "osint_enrichment",
  "risk_rule_evaluation",
  "deep_investigation",
  "analyst_review"
] as const;

export type WorkflowPhase = (typeof workflowPhaseKeys)[number];
export type WorkflowStatus = Case["status"];

export type WorkflowPhaseDefinition = {
  key: WorkflowPhase;
  label: string;
  description: string;
};

export const WORKFLOW_PHASES: WorkflowPhaseDefinition[] = [
  {
    key: "identity_variant_preparation",
    label: "Identity & Variants",
    description: "Normalize the subject and prepare retrieval variants."
  },
  {
    key: "core_sanctions_screening",
    label: "Core Screening",
    description: "Screen the subject against configured sanctions and watchlists."
  },
  {
    key: "registry_ownership_pass",
    label: "Registry & Ownership",
    description: "Resolve the entity and collect ownership and linked-party data."
  },
  {
    key: "osint_enrichment",
    label: "OSINT Enrichment",
    description: "Discover supporting sources and unresolved leads."
  },
  {
    key: "risk_rule_evaluation",
    label: "Risk Evaluation",
    description: "Apply deterministic rules and compute blockers and suggested risk."
  },
  {
    key: "deep_investigation",
    label: "Deep Investigation",
    description: "Agentic deep-dive: entity enrichment, ownership, key persons, adverse media, and narrative synthesis."
  },
  {
    key: "analyst_review",
    label: "Analyst Review",
    description: "Present the case to an analyst for review and disposition."
  }
];

export const AUTOMATED_PHASE_KEYS = WORKFLOW_PHASES.slice(0, -1).map(
  (phase) => phase.key
);

export function getPhaseDefinition(
  phase: WorkflowPhase | null | undefined
): WorkflowPhaseDefinition | null {
  if (!phase) {
    return null;
  }

  return WORKFLOW_PHASES.find((entry) => entry.key === phase) ?? null;
}

export function getFirstAutomatedPhase(): WorkflowPhase {
  const first = AUTOMATED_PHASE_KEYS[0];

  if (!first) {
    throw new Error("No automated workflow phases configured.");
  }

  return first;
}

export function getNextAutomatedPhase(
  currentPhase: WorkflowPhase | null | undefined
): WorkflowPhase | null {
  if (!currentPhase) {
    return getFirstAutomatedPhase();
  }

  const currentIndex = AUTOMATED_PHASE_KEYS.indexOf(currentPhase);
  if (currentIndex === -1) {
    return getFirstAutomatedPhase();
  }

  return AUTOMATED_PHASE_KEYS[currentIndex + 1] ?? null;
}

export function getWorkflowProgress(
  currentPhase: WorkflowPhase | null | undefined
) {
  const total = WORKFLOW_PHASES.length;
  const currentIndex = currentPhase
    ? WORKFLOW_PHASES.findIndex((phase) => phase.key === currentPhase)
    : -1;

  return {
    total,
    currentIndex,
    completedCount: currentIndex < 0 ? 0 : currentIndex,
    phase: getPhaseDefinition(currentPhase)
  };
}
