import { randomUUID } from "node:crypto";

import { appendCaseEvent, prisma, seedDefaults } from "@aml-dd/db";
import { computeNextWorkflowTransition } from "@aml-dd/workflow";

import { executeCasePhase } from "./sanctions-executor";

export function createSerializedWorkflowTickRunner(runTick: () => Promise<void>) {
  let inFlight: Promise<void> | null = null;

  return () => {
    if (inFlight) {
      return inFlight;
    }

    inFlight = Promise.resolve()
      .then(runTick)
      .finally(() => {
        inFlight = null;
      });

    return inFlight;
  };
}

export async function runCaseWorkflowTick(db = prisma) {
  await seedDefaults(db);

  const cases = await db.case.findMany({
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
    try {
      if (caseRecord.status === "queued") {
        const transition = computeNextWorkflowTransition({
          status: caseRecord.status,
          currentPhase: caseRecord.currentPhase as never
        });

        if (!transition) {
          continue;
        }

        const now = new Date();

        await db.case.update({
          where: { id: caseRecord.id },
          data: {
            status: transition.nextStatus,
            currentPhase: transition.nextPhase,
            updatedAt: now
          }
        });

        await appendCaseEvent(db, {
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
        continue;
      }

      await executeCasePhase(db, {
        id: caseRecord.id,
        currentPhase: caseRecord.currentPhase,
        primarySubjectId: caseRecord.primarySubjectId,
        policyVersion: caseRecord.policyVersion
      });

      const transition = computeNextWorkflowTransition({
        status: caseRecord.status,
        currentPhase: caseRecord.currentPhase as never
      });

      if (!transition) {
        continue;
      }

      const now = new Date();

      await db.case.update({
        where: { id: caseRecord.id },
        data: {
          status: transition.nextStatus,
          currentPhase: transition.nextPhase,
          updatedAt: now
        }
      });

      await appendCaseEvent(db, {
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
    } catch (error) {
      const now = new Date().toISOString();
      await db.case.update({
        where: { id: caseRecord.id },
        data: {
          status: "failed",
          updatedAt: new Date(now)
        }
      });
      await appendCaseEvent(db, {
        id: randomUUID(),
        caseId: caseRecord.id,
        actorType: "worker",
        eventType: "phase_failed",
        summary:
          error instanceof Error ? error.message : "Workflow phase execution failed.",
        payload: {
          currentPhase: caseRecord.currentPhase,
          error: error instanceof Error ? error.message : "Unknown worker error"
        },
        createdAt: now
      });
    }
  }
}
