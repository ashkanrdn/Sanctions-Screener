"use client";

import { useState, type ReactNode } from "react";

import type { MatchCandidate } from "@aml-dd/contracts";
import { getSourceProfile } from "@aml-dd/connectors/sanctions";
import { ChevronDown } from "lucide-react";

export function CandidateList(props: { matchCandidates: MatchCandidate[] }) {
  if (props.matchCandidates.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No material OFAC candidates were written for this case yet.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {props.matchCandidates.map((candidate) => (
        <CandidateCard key={candidate.id} candidate={candidate} />
      ))}
    </div>
  );
}

function CandidateCard(props: { candidate: MatchCandidate }) {
  const { candidate } = props;
  const [open, setOpen] = useState(false);
  const source = getSourceProfile(candidate.sourceListId);

  return (
    <article className="rounded-lg border border-border/70 bg-background">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {source?.name ?? candidate.sourceListId}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <MatchBadge state={candidate.matchState} />
          <span className="font-heading text-xs tabular-nums text-muted-foreground">
            {formatScore(candidate.scores.overall)}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-border/70 px-4 pb-4 pt-3 space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge>{candidate.matchState.replaceAll("_", " ")}</Badge>
              <Badge>{candidate.reasoningLevel.replaceAll("_", " ")}</Badge>
            </div>

            <p className="text-sm">{candidate.assessmentSummary}</p>
            <p className="text-xs text-muted-foreground">
              Recommended: {candidate.recommendedAction.replaceAll("_", " ")}
            </p>

            <dl className="grid grid-cols-4 gap-x-3 gap-y-2 text-xs">
              <ScoreMetric label="Overall" value={formatScore(candidate.scores.overall)} />
              <ScoreMetric label="Name" value={formatScore(candidate.scores.name)} />
              <ScoreMetric label="Identifiers" value={formatScore(candidate.scores.identifiers)} />
              <ScoreMetric label="DOB" value={formatScore(candidate.scores.dob)} />
            </dl>

            <div className="grid gap-3 text-sm md:grid-cols-3">
              <FieldList
                title="Matched"
                values={recordToDisplayLines(candidate.matchedFields)}
              />
              <FieldList
                title="Conflicting"
                values={recordToDisplayLines(candidate.conflictingFields)}
              />
              <FieldList title="Missing" values={candidate.missingFields} />
            </div>

            <p className="text-xs text-muted-foreground">
              Query: {candidate.queryVariant}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

function MatchBadge(props: { state: string }) {
  const s = props.state.toLowerCase();
  let cls = "border-border text-muted-foreground";
  if (s === "match" || s.includes("confirmed")) {
    cls = "border-red-200 bg-red-50 text-red-700";
  } else if (s.includes("likely") || s.includes("possible")) {
    cls = "border-amber-200 bg-amber-50 text-amber-700";
  } else if (s.includes("no_match") || s.includes("clear")) {
    cls = "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {props.state.replaceAll("_", " ")}
    </span>
  );
}

function ScoreMetric(props: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {props.label}
      </dt>
      <dd className="font-heading tabular-nums text-xs text-foreground">{props.value}</dd>
    </div>
  );
}

function FieldList(props: { title: string; values: string[] }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {props.title}
      </p>
      {props.values.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">—</p>
      ) : (
        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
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
    <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">
      {props.children}
    </span>
  );
}

function formatScore(value: number | undefined) {
  return value === undefined ? "—" : value.toFixed(3);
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
