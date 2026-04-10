import type { CaseEvent } from "@aml-dd/contracts";

import type { WorkflowTransition } from "./engine/transitions";

export function createWorkflowEvent(input: {
  id: string;
  caseId: string;
  transition: WorkflowTransition;
  createdAt: string;
}): CaseEvent {
  return {
    id: input.id,
    caseId: input.caseId,
    actorType: "worker",
    eventType: input.transition.eventType,
    summary: input.transition.summary,
    payload: {
      nextStatus: input.transition.nextStatus,
      nextPhase: input.transition.nextPhase
    },
    createdAt: input.createdAt
  };
}
