import type { WorkflowStatus } from "../phases";
import {
  getFirstAutomatedPhase,
  getNextAutomatedPhase,
  getPhaseDefinition,
  type WorkflowPhase
} from "../phases";

export type WorkflowTransition = {
  nextStatus: WorkflowStatus;
  nextPhase: WorkflowPhase;
  eventType: string;
  summary: string;
};

export function computeNextWorkflowTransition(input: {
  status: WorkflowStatus;
  currentPhase?: WorkflowPhase | null;
}): WorkflowTransition | null {
  if (input.status === "queued") {
    const nextPhase = getFirstAutomatedPhase();
    const phase = getPhaseDefinition(nextPhase);

    return {
      nextStatus: "investigating",
      nextPhase,
      eventType: "phase_started",
      summary: `Investigation started: ${phase?.label ?? nextPhase}`
    };
  }

  if (input.status !== "investigating") {
    return null;
  }

  const nextPhase = getNextAutomatedPhase(input.currentPhase);

  if (nextPhase) {
    const phase = getPhaseDefinition(nextPhase);
    return {
      nextStatus: "investigating",
      nextPhase,
      eventType: "phase_started",
      summary: `Advanced to ${phase?.label ?? nextPhase}`
    };
  }

  return {
    nextStatus: "awaiting_analyst",
    nextPhase: "analyst_review",
    eventType: "awaiting_analyst",
    summary: "Automated workflow complete. Analyst review is required."
  };
}
