import type { ReactNode } from "react";

import type { MatchCandidate } from "@aml-dd/contracts";
import { getSourceProfile } from "@aml-dd/connectors";

export function CandidateList(props: { matchCandidates: MatchCandidate[] }) {
  if (props.matchCandidates.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No material OFAC candidates were written for this case yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {props.matchCandidates.map((candidate) => {
        const source = getSourceProfile(candidate.sourceListId);

        return (
          <article
            key={candidate.id}
            className="rounded-lg border border-border/70 bg-background p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium">
                  {source?.name ?? candidate.sourceListId}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Query variant: {candidate.queryVariant}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge>{candidate.matchState.replaceAll("_", " ")}</Badge>
                <Badge>{candidate.reasoningLevel.replaceAll("_", " ")}</Badge>
              </div>
            </div>

            <p className="mt-3 text-sm">{candidate.assessmentSummary}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Recommended action: {candidate.recommendedAction.replaceAll("_", " ")}
            </p>

            <dl className="mt-3 grid gap-3 text-xs text-muted-foreground md:grid-cols-2">
              <Metric label="Overall score" value={formatScore(candidate.scores.overall)} />
              <Metric label="Name score" value={formatScore(candidate.scores.name)} />
              <Metric
                label="Identifier score"
                value={formatScore(candidate.scores.identifiers)}
              />
              <Metric label="DOB score" value={formatScore(candidate.scores.dob)} />
            </dl>

            <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
              <FieldList
                title="Matched fields"
                values={recordToDisplayLines(candidate.matchedFields)}
              />
              <FieldList
                title="Conflicting fields"
                values={recordToDisplayLines(candidate.conflictingFields)}
              />
              <FieldList title="Missing fields" values={candidate.missingFields} />
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Metric(props: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/70 bg-background p-3">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {props.label}
      </dt>
      <dd className="mt-1 text-sm text-foreground">{props.value}</dd>
    </div>
  );
}

function FieldList(props: { title: string; values: string[] }) {
  return (
    <div className="rounded-lg border border-border/70 bg-background p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        {props.title}
      </p>
      {props.values.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">None recorded.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {props.values.map((value) => (
            <li key={value}>{value}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Badge(props: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-border px-2 py-1 text-[11px]">
      {props.children}
    </span>
  );
}

function formatScore(value: number | undefined) {
  return value === undefined ? "n/a" : value.toFixed(3);
}

function recordToDisplayLines(record: Record<string, unknown>) {
  return Object.entries(record).map(([key, value]) => `${key}: ${formatValue(value)}`);
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((entry) => formatValue(entry)).join(", ");
  }

  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, nested]) => `${key}=${formatValue(nested)}`)
      .join("; ");
  }

  return String(value);
}
