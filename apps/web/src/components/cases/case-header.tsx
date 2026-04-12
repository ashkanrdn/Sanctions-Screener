"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { isFinalReportReady, openFinalReportWindow } from "@/lib/final-report";

export function CaseHeader(props: {
  caseId: string;
  caseStatus: string;
  subjectName: string;
  riskLabel: string;
  stageLabel: string;
  statusLabel: string;
  onChanged?: () => void;
}) {
  const canOpenFinalReport = isFinalReportReady(props.caseStatus);
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState<"start" | "cancel" | null>(
    null
  );

  async function runAction(action: "start" | "cancel") {
    setPendingAction(action);

    await fetch(`/api/cases/${props.caseId}/${action}`, {
      method: "POST"
    });

    router.refresh();
    props.onChanged?.();
    setPendingAction(null);
  }

  return (
    <header className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <p className="text-xs uppercase text-muted-foreground">Case review</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {props.subjectName}
          </h1>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-border px-3 py-1">
              Risk: {props.riskLabel}
            </span>
            <span className="rounded-full border border-border px-3 py-1">
              Stage: {props.stageLabel}
            </span>
            <span className="rounded-full border border-border px-3 py-1">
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
            disabled={pendingAction !== null}
          >
            {pendingAction === "start" ? "Starting..." : "Start workflow"}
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
        </div>
      </div>
    </header>
  );
}
