"use client";

import { useState } from "react";

import type { Finding, RiskDecision } from "@aml-dd/contracts";

import { Button } from "@/components/ui/button";

import { Panel } from "./panel";

type PendingFinding = Finding & {
  status: "system_generated" | "needs_follow_up" | "accepted_unverified";
};

export function DecisionPanel(props: {
  caseId: string;
  findings: Finding[];
  riskDecisions: RiskDecision[];
  currentRiskLabel: string;
  onChanged: () => void;
}) {
  const pendingFindings = props.findings.filter(isPendingFinding);
  const suggestedDecision = props.riskDecisions.find(
    (decision) => decision.createdBy === "rules"
  );
  const [rating, setRating] = useState(
    suggestedDecision?.rating ?? props.currentRiskLabel
  );
  const [reasonCode, setReasonCode] = useState("manual-review-complete");
  const [rationale, setRationale] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitReview() {
    setSubmittingReview(true);
    setError(null);

    const response = await fetch(`/api/cases/${props.caseId}/analyst-review`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        rating,
        reasonCode,
        rationale
      })
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({ error: "Review failed" }))) as {
        error?: string;
      };
      setError(payload.error ?? "Review failed");
      setSubmittingReview(false);
      return;
    }

    setSubmittingReview(false);
    setReasonCode("manual-review-complete");
    setRationale("");
    props.onChanged();
  }

  return (
    <Panel
      title="Decision panel"
      subtitle="Dispose findings and record the analyst's final rating."
    >
      <div className="h-[min(28rem,45vh)] overflow-y-auto overflow-x-hidden overscroll-y-contain [scrollbar-gutter:stable] pr-1">
        <div className="space-y-4">
          <div className="text-sm">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Suggested risk</p>
            <p className="mt-0.5 font-medium">{suggestedDecision?.rating ?? "—"}</p>
            {suggestedDecision ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {suggestedDecision.rationale}
              </p>
            ) : null}
          </div>

          <div className="space-y-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Pending findings ({pendingFindings.length})
            </p>
            {pendingFindings.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No unresolved findings remain.
              </p>
            ) : (
              pendingFindings.map((finding) => (
                <FindingDecisionCard
                  key={finding.id}
                  caseId={props.caseId}
                  finding={finding}
                  onChanged={props.onChanged}
                />
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Final analyst rating</p>

            <label className="block space-y-1.5">
              <span className="text-xs text-muted-foreground">Rating</span>
              <select
                value={rating}
                onChange={(event) => {
                  setRating(event.target.value);
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
                <option value="incomplete">Incomplete</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-muted-foreground">Reason code</span>
              <input
                value={reasonCode}
                onChange={(event) => {
                  setReasonCode(event.target.value);
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                placeholder="manual-review-complete"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-muted-foreground">Rationale</span>
              <textarea
                value={rationale}
                onChange={(event) => {
                  setRationale(event.target.value);
                }}
                className="min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                placeholder="Summarize why this rating should stand."
              />
            </label>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <Button
              type="button"
              disabled={submittingReview}
              onClick={() => {
                void submitReview();
              }}
            >
              {submittingReview ? "Saving review..." : "Record analyst decision"}
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function FindingDecisionCard(props: {
  caseId: string;
  finding: PendingFinding;
  onChanged: () => void;
}) {
  const [reasonCode, setReasonCode] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState<"confirm" | "dismiss" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(action: "confirm" | "dismiss") {
    setSubmitting(action);
    setError(null);

    const response = await fetch(
      `/api/cases/${props.caseId}/findings/${props.finding.id}/disposition`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action,
          reasonCode,
          note
        })
      }
    );

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({ error: "Disposition failed" }))) as {
        error?: string;
      };
      setError(payload.error ?? "Disposition failed");
      setSubmitting(null);
      return;
    }

    setSubmitting(null);
    setReasonCode("");
    setNote("");
    props.onChanged();
  }

  return (
    <article className="rounded-lg border border-border/70 bg-background p-3">
      <p className="text-sm font-medium">{props.finding.title}</p>
      <p className="mt-2 text-xs text-muted-foreground">{props.finding.summary}</p>

      <label className="mt-3 block space-y-2">
        <span className="text-xs text-muted-foreground">Reason code</span>
        <input
          value={reasonCode}
          onChange={(event) => {
            setReasonCode(event.target.value);
          }}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          placeholder="matched-identifiers"
        />
      </label>

      <label className="mt-3 block space-y-2">
        <span className="text-xs text-muted-foreground">Analyst note</span>
        <textarea
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
          className="min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          placeholder="Explain why this finding should be confirmed or dismissed."
        />
      </label>

      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      <div className="mt-3 flex gap-2">
        <Button
          type="button"
          disabled={submitting !== null}
          onClick={() => {
            void submit("confirm");
          }}
        >
          {submitting === "confirm" ? "Confirming..." : "Confirm"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={submitting !== null}
          onClick={() => {
            void submit("dismiss");
          }}
        >
          {submitting === "dismiss" ? "Dismissing..." : "Dismiss"}
        </Button>
      </div>
    </article>
  );
}

function isPendingFinding(
  finding: Finding
): finding is PendingFinding {
  return (
    finding.status === "system_generated" ||
    finding.status === "needs_follow_up" ||
    finding.status === "accepted_unverified"
  );
}
