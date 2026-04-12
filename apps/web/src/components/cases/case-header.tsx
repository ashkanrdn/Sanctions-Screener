"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { isFinalReportReady, openFinalReportWindow } from "@/lib/final-report";
import { riskBadgeClass } from "@/lib/risk";

export function CaseHeader(props: {
  caseId: string;
  caseStatus: string;
  subjectName: string;
  riskLabel: string;
  stageLabel: string;
  statusLabel: string;
  /** When true, automated investigation is queued or running — hide duplicate starts */
  workflowInProgress?: boolean;
  onChanged?: () => void;
}) {
  const canOpenFinalReport = isFinalReportReady(props.caseStatus);
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState<
    "start" | "cancel" | "archive" | null
  >(null);

  async function runAction(action: "start" | "cancel" | "archive") {
    setPendingAction(action);

    const response = await fetch(`/api/cases/${props.caseId}/${action}`, {
      method: "POST"
    });

    if (!response.ok) {
      setPendingAction(null);
      return;
    }

    props.onChanged?.();

    if (action === "archive") {
      router.push("/cases");
      router.refresh();
      return;
    }

    router.refresh();
    setPendingAction(null);
  }

  return (
    <header className="space-y-2">
      <Link
        href="/cases"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Cases
      </Link>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="font-heading text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Case review
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              {props.subjectName}
            </h1>
            <div className="flex flex-wrap gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-medium ${riskBadgeClass(props.riskLabel)}`}
              >
                Risk: {props.riskLabel}
              </span>
              <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                Stage: {props.stageLabel}
              </span>
              <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                Status: {props.statusLabel}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => {
                void runAction("start");
              }}
              disabled={pendingAction !== null || props.workflowInProgress}
            >
              {pendingAction === "start"
                ? "Starting..."
                : props.workflowInProgress
                  ? "Workflow running"
                  : "Start workflow"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                openFinalReportWindow(window, props.caseId);
              }}
              disabled={pendingAction !== null || !canOpenFinalReport}
              title={
                canOpenFinalReport
                  ? "Open the final HTML report in a new tab."
                  : "Final reports are available after analyst review is complete."
              }
            >
              Open final report
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void runAction("cancel");
              }}
              disabled={pendingAction !== null}
            >
              {pendingAction === "cancel" ? "Cancelling..." : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                void runAction("archive");
              }}
              disabled={pendingAction !== null}
            >
              {pendingAction === "archive" ? "Archiving..." : "Archive"}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
