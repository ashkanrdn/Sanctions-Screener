"use client";

import { useState, type ReactNode } from "react";

import type {
  Finding,
  Lead,
  MatchCandidate,
  RiskDecision,
  SourceCoverage
} from "@aml-dd/contracts";
import { getSourceProfile } from "@aml-dd/connectors/sanctions";
import { ChevronDown } from "lucide-react";

import { CandidateList } from "./candidate-list";
import { Panel } from "./panel";

export function ResultsOverview(props: {
  matchCandidates: MatchCandidate[];
  findings: Finding[];
  leads: Lead[];
  sourceCoverage: SourceCoverage[];
  riskDecisions: RiskDecision[];
}) {
  const groupedFindings = groupFindings(props.findings);
  const latestDecision = props.riskDecisions[0];
  const sourceSignals = props.sourceCoverage.map((coverage) =>
    buildSourceSignalSummary(coverage, props.matchCandidates)
  );
  const visibilitySummary = buildVisibilitySummary(
    props.matchCandidates,
    props.findings,
    props.leads,
    props.sourceCoverage
  );
  const policyDrivers = buildPolicyDrivers(props.matchCandidates, props.sourceCoverage);

  return (
    <div className="space-y-4">
      <Panel
        title="Decision visibility"
        subtitle="Why this case is blocked, escalated, or clear at a glance."
      >
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <VisibilityStat
            label="Confirmed hits"
            value={String(visibilitySummary.confirmedHits)}
            tone={visibilitySummary.confirmedHits > 0 ? "critical" : "neutral"}
            detail={
              visibilitySummary.confirmedHits > 0
                ? "Direct confirmed match evidence exists."
                : "No confirmed candidates recorded."
            }
          />
          <VisibilityStat
            label="Unresolved candidates"
            value={String(visibilitySummary.unresolvedCandidates)}
            tone={visibilitySummary.unresolvedCandidates > 0 ? "warning" : "neutral"}
            detail={
              visibilitySummary.unresolvedCandidates > 0
                ? "These keep the case in analyst-review territory."
                : "No possible or inconclusive candidates remain."
            }
          />
          <VisibilityStat
            label="Open findings or leads"
            value={String(visibilitySummary.openReviewItems)}
            tone={visibilitySummary.openReviewItems > 0 ? "warning" : "neutral"}
            detail={
              visibilitySummary.openReviewItems > 0
                ? "Analyst action is still required."
                : "No unresolved review items are visible."
            }
          />
          <VisibilityStat
            label="Coverage gaps"
            value={String(visibilitySummary.coverageGaps)}
            tone={visibilitySummary.coverageGaps > 0 ? "warning" : "neutral"}
            detail={
              visibilitySummary.coverageGaps > 0
                ? "At least one active source did not complete cleanly."
                : "All active sources completed without a coverage error."
            }
          />
        </div>
      </Panel>

      <Panel
        title="OFAC candidates"
        subtitle="Deterministic candidate assessment with explainability."
        count={props.matchCandidates.length}
      >
        <CandidateList matchCandidates={props.matchCandidates} />
      </Panel>

      <Panel
        title="Findings"
        subtitle="Grouped by analyst-facing category."
        count={props.findings.length}
      >
        <div className="space-y-4">
          {groupedFindings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No findings have been derived from the current screening evidence yet.
            </p>
          ) : (
            groupedFindings.map(([category, findings]) => (
              <section key={category} className="space-y-2">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-medium">{category.replaceAll("_", " ")}</h3>
                  <span className="rounded border border-border px-1.5 font-heading text-[10px] leading-5 text-muted-foreground">
                    {findings.length}
                  </span>
                </div>
                {findings.map((finding) => (
                  <FindingItem key={finding.id} finding={finding} />
                ))}
              </section>
            ))
          )}
        </div>
      </Panel>

      <Panel
        title="Coverage, Source Signals & Decision"
        subtitle="Each source shows both search coverage and the strongest signal it produced, followed by the latest rule-owned outcome."
        count={props.sourceCoverage.length}
        collapsible
        defaultOpen={true}
      >
        <div className="space-y-2">
          {sourceSignals.map((signal) => (
            <div
              key={signal.coverage.id}
              className="space-y-2 rounded-lg border border-border/70 bg-background px-3 py-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">
                  {signal.sourceName}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge>{signal.coverageLabel}</Badge>
                  {signal.highestMatchLabel ? (
                    <Badge tone={signal.highestMatchTone}>{signal.highestMatchLabel}</Badge>
                  ) : null}
                </div>
              </div>
              <p className="text-sm text-foreground">{signal.primaryMessage}</p>
              <p className="text-xs text-muted-foreground">{signal.secondaryMessage}</p>
            </div>
          ))}

          <div className="rounded-lg border border-border/70 bg-background p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">Latest rule-owned outcome</p>
              {latestDecision ? <Badge tone={toneForRating(latestDecision.rating)}>{latestDecision.rating}</Badge> : null}
            </div>
            {latestDecision ? (
              <>
                <p className="mt-2 text-sm text-foreground">{latestDecision.rationale}</p>
                <div className="mt-3 space-y-2">
                  {policyDrivers.map((driver) => (
                    <div
                      key={driver.label}
                      className="flex items-start justify-between gap-3 rounded border border-border/60 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {driver.label}
                        </p>
                        <p className="mt-0.5 text-sm">{driver.value}</p>
                      </div>
                      <Badge tone={driver.tone}>{driver.badge}</Badge>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <Badge>{latestDecision.ruleId}</Badge>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                No deterministic policy decision is available yet.
              </p>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function FindingItem(props: { finding: Finding }) {
  const { finding } = props;
  const [open, setOpen] = useState(false);

  return (
    <article className="rounded-lg border border-border/70 bg-background">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{finding.title}</span>
        <div className="flex shrink-0 items-center gap-2">
          <Badge>{finding.status.replaceAll("_", " ")}</Badge>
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
          <div className="border-t border-border/70 px-3 pb-3 pt-2 space-y-2">
            <p className="text-sm text-muted-foreground">{finding.summary}</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge>{finding.evidenceTier.replaceAll("_", " ")}</Badge>
              {finding.sourceRefs.map((sourceRef) => (
                <Badge key={sourceRef}>
                  {getSourceProfile(sourceRef)?.name ?? sourceRef}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function Badge(props: { children: ReactNode; tone?: Tone }) {
  return (
    <Pill tone={props.tone ?? "neutral"}>{props.children}</Pill>
  );
}

function VisibilityStat(props: {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-background p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {props.label}
        </p>
        <Pill tone={props.tone}>{props.value}</Pill>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{props.detail}</p>
    </div>
  );
}

type Tone = "neutral" | "warning" | "critical" | "success";

function Pill(props: { children: ReactNode; tone: Tone }) {
  const toneClass =
    props.tone === "critical"
      ? "border-red-300 bg-red-50 text-red-800"
      : props.tone === "warning"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : props.tone === "success"
          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
          : "border-border bg-transparent text-foreground";

  return (
    <span className={`rounded-full border px-2 py-0.5 text-[11px] ${toneClass}`}>
      {props.children}
    </span>
  );
}

function groupFindings(findings: Finding[]) {
  const grouped = new Map<string, Finding[]>();
  for (const finding of findings) {
    const current = grouped.get(finding.category) ?? [];
    current.push(finding);
    grouped.set(finding.category, current);
  }
  return [...grouped.entries()];
}

function buildSourceSignalSummary(
  coverage: SourceCoverage,
  matchCandidates: MatchCandidate[]
) {
  const sourceName =
    getSourceProfile(coverage.sourceDefinitionId)?.name ?? coverage.sourceDefinitionId;
  const candidates = matchCandidates
    .filter((candidate) => candidate.sourceListId === coverage.sourceDefinitionId)
    .sort((left, right) => scoreMatchState(right.matchState) - scoreMatchState(left.matchState));
  const highest = candidates[0];

  const coverageLabel =
    coverage.coverageState === "found_result"
      ? "candidate found"
      : coverage.coverageState === "searched_no_result"
        ? "searched clean"
        : coverage.coverageState.replaceAll("_", " ");

  if (coverage.coverageState === "error" || coverage.errorSummary) {
    return {
      coverage,
      sourceName,
      coverageLabel,
      highestMatchLabel: null,
      highestMatchTone: "warning" as Tone,
      primaryMessage: "This source did not complete successfully.",
      secondaryMessage:
        coverage.errorSummary ?? "Coverage failed before a candidate decision could be made."
    };
  }

  if (!highest) {
    return {
      coverage,
      sourceName,
      coverageLabel,
      highestMatchLabel: null,
      highestMatchTone: "neutral" as Tone,
      primaryMessage:
        coverage.coverageState === "searched_no_result"
          ? "The source was searched and no candidate cleared the threshold."
          : "The source was searched, but no decision-critical candidate is visible.",
      secondaryMessage:
        coverage.querySummary ??
        "Coverage is about whether the search completed, not whether the person is a hit."
    };
  }

  return {
    coverage,
    sourceName,
    coverageLabel,
    highestMatchLabel: highest.matchState.replaceAll("_", " "),
    highestMatchTone: toneForMatchState(highest.matchState),
    primaryMessage: messageForMatchState(highest.matchState),
    secondaryMessage:
      highest.assessmentSummary ??
      coverage.querySummary ??
      "A candidate was found, and the match state above explains how strong it is."
  };
}

function buildVisibilitySummary(
  matchCandidates: MatchCandidate[],
  findings: Finding[],
  leads: Lead[],
  sourceCoverage: SourceCoverage[]
) {
  const confirmedHits = matchCandidates.filter(
    (candidate) => candidate.matchState === "confirmed_hit"
  ).length;
  const unresolvedCandidates = matchCandidates.filter((candidate) =>
    candidate.matchState === "possible_hit" || candidate.matchState === "inconclusive"
  ).length;
  const openFindings = findings.filter((finding) =>
    finding.status === "system_generated" ||
    finding.status === "needs_follow_up" ||
    finding.status === "accepted_unverified"
  ).length;
  const openLeads = leads.filter((lead) =>
    lead.status === "new" || lead.status === "needs_follow_up"
  ).length;
  const coverageGaps = sourceCoverage.filter((coverage) =>
    coverage.coverageState === "error" ||
    coverage.coverageState === "blocked" ||
    coverage.coverageState === "unavailable"
  ).length;

  return {
    confirmedHits,
    unresolvedCandidates,
    openReviewItems: openFindings + openLeads,
    coverageGaps
  };
}

function buildPolicyDrivers(
  matchCandidates: MatchCandidate[],
  sourceCoverage: SourceCoverage[]
) {
  const confirmedCritical = matchCandidates.filter(
    (candidate) => candidate.sourceListId === "ofac-sdn" && candidate.matchState === "confirmed_hit"
  ).length;
  const confirmedHigh = matchCandidates.filter(
    (candidate) => candidate.sourceListId !== "ofac-sdn" && candidate.matchState === "confirmed_hit"
  ).length;
  const unresolved = matchCandidates.filter(
    (candidate) => candidate.matchState === "possible_hit" || candidate.matchState === "inconclusive"
  ).length;
  const coverageGaps = sourceCoverage.filter((coverage) =>
    coverage.coverageState === "error" ||
    coverage.coverageState === "blocked" ||
    coverage.coverageState === "unavailable"
  ).length;

  return [
    {
      label: "Critical-source confirmed hits",
      value:
        confirmedCritical > 0
          ? `${confirmedCritical} confirmed critical-source hit${confirmedCritical === 1 ? "" : "s"}`
          : "None visible",
      badge: confirmedCritical > 0 ? "driving" : "clear",
      tone: confirmedCritical > 0 ? ("critical" as Tone) : ("success" as Tone)
    },
    {
      label: "Confirmed non-critical hits",
      value:
        confirmedHigh > 0
          ? `${confirmedHigh} confirmed hit${confirmedHigh === 1 ? "" : "s"} on non-critical sources`
          : "None visible",
      badge: confirmedHigh > 0 ? "driving" : "clear",
      tone: confirmedHigh > 0 ? ("warning" as Tone) : ("success" as Tone)
    },
    {
      label: "Unresolved candidates",
      value:
        unresolved > 0
          ? `${unresolved} possible or inconclusive candidate${unresolved === 1 ? "" : "s"}`
          : "No unresolved candidates visible",
      badge: unresolved > 0 ? "review" : "clear",
      tone: unresolved > 0 ? ("warning" as Tone) : ("success" as Tone)
    },
    {
      label: "Coverage gaps",
      value:
        coverageGaps > 0
          ? `${coverageGaps} active source gap${coverageGaps === 1 ? "" : "s"}`
          : "No active-source gap visible",
      badge: coverageGaps > 0 ? "gap" : "clear",
      tone: coverageGaps > 0 ? ("warning" as Tone) : ("success" as Tone)
    }
  ];
}

function scoreMatchState(matchState: MatchCandidate["matchState"]) {
  switch (matchState) {
    case "confirmed_hit":
      return 4;
    case "possible_hit":
      return 3;
    case "inconclusive":
      return 2;
    case "no_hit":
      return 1;
    default:
      return 0;
  }
}

function toneForMatchState(matchState: MatchCandidate["matchState"]): Tone {
  switch (matchState) {
    case "confirmed_hit":
      return "critical";
    case "possible_hit":
    case "inconclusive":
      return "warning";
    case "no_hit":
      return "success";
    default:
      return "neutral";
  }
}

function toneForRating(rating: RiskDecision["rating"]): Tone {
  switch (rating) {
    case "critical":
      return "critical";
    case "high":
    case "incomplete":
      return "warning";
    case "low":
      return "success";
    default:
      return "neutral";
  }
}

function messageForMatchState(matchState: MatchCandidate["matchState"]) {
  switch (matchState) {
    case "confirmed_hit":
      return "This source produced a confirmed match candidate.";
    case "possible_hit":
      return "This source produced an unresolved candidate that still needs analyst review.";
    case "inconclusive":
      return "This source produced a strong candidate, but the case still lacks enough identifiers to confirm or clear it.";
    case "no_hit":
      return "This source produced a candidate that was subsequently cleared.";
    default:
      return "This source produced candidate activity.";
  }
}
