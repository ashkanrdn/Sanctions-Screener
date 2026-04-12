"use client";

import type { Case } from "@aml-dd/contracts";

const AUTOMATED_RUNNING: ReadonlyArray<Case["status"]> = ["queued", "investigating"];

export function isWorkflowAutomatedRunning(status: Case["status"]): boolean {
  return AUTOMATED_RUNNING.includes(status);
}

export function WorkflowActivityBanner(props: {
  status: Case["status"];
  stageLabel: string;
}) {
  if (!isWorkflowAutomatedRunning(props.status)) {
    return null;
  }

  const headline =
    props.status === "queued"
      ? "Queued — investigation will start shortly"
      : "Investigation running in the background";

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
    >
      <span
        className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
        aria-hidden
      />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-foreground">{headline}</p>
        <p className="font-mono text-xs text-muted-foreground">
          Current stage: {props.stageLabel}
        </p>
      </div>
    </div>
  );
}
