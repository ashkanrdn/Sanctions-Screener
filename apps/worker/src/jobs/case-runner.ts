import { randomUUID } from "node:crypto";

import { appendCaseEvent, prisma } from "@aml-dd/db";
import { computeNextWorkflowTransition } from "@aml-dd/workflow";

export async function runCaseWorkflowTick() {
  const cases = await prisma.case.findMany({
    where: {
      status: {
        in: ["queued", "investigating"]
      }
    },
    orderBy: {
      updatedAt: "asc"
    },
    take: 10
  });

  for (const caseRecord of cases) {
    const transition = computeNextWorkflowTransition({
      status: caseRecord.status,
      currentPhase: caseRecord.currentPhase as never
    });

    if (!transition) {
      continue;
    }

    const now = new Date();

    await prisma.case.update({
      where: { id: caseRecord.id },
      data: {
        status: transition.nextStatus,
        currentPhase: transition.nextPhase,
        updatedAt: now
      }
    });

    await appendCaseEvent(prisma, {
      id: randomUUID(),
      caseId: caseRecord.id,
      actorType: "worker",
      eventType: transition.eventType,
      summary: transition.summary,
      payload: {
        nextStatus: transition.nextStatus,
        nextPhase: transition.nextPhase
      },
      createdAt: now.toISOString()
    });
  }
}
