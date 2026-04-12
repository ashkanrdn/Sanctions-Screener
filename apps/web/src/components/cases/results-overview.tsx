import type { ReactNode } from "react";

import type {
  Finding,
  Lead,
  MatchCandidate,
  RiskDecision,
  SourceCoverage
} from "@aml-dd/contracts";
import { getSourceProfile } from "@aml-dd/connectors";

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

  return (
    <div className="space-y-4">
      <Panel
        title="OFAC candidates"
        subtitle="Deterministic candidate assessment with explainability."
      >
        <CandidateList matchCandidates={props.matchCandidates} />
      </Panel>

      <Panel
        title="Findings"
        subtitle="Grouped by analyst-facing category."
      >
        <div className="space-y-4">
          {groupedFindings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No findings have been derived from the current screening evidence yet.
            </p>
          ) : (
            groupedFindings.map(([category, findings]) => (
              <section key={category} className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium">{category.replaceAll("_", " ")}</h3>
                  <span className="rounded-full border border-border px-2 py-1 text-xs">
                    {findings.length}
                  </span>
                </div>
                {findings.map((finding) => (
                  <article
                    key={finding.id}
                    className="rounded-lg border border-border/70 bg-background p-4"
                  >
                    <p className="text-sm font-medium">{finding.title}</p>
                    <p className="mt-2 text-sm text-muted-foreground">{finding.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <Badge>{finding.evidenceTier.replaceAll("_", " ")}</Badge>
                      <Badge>{finding.status.replaceAll("_", " ")}</Badge>
                      {finding.sourceRefs.map((sourceRef) => (
                        <Badge key={sourceRef}>
                          {getSourceProfile(sourceRef)?.name ?? sourceRef}
                        </Badge>
                      ))}
                    </div>
                  </article>
                ))}
              </section>
            ))
          )}
        </div>
      </Panel>

      <Panel title="Coverage & Policy" subtitle="Active source coverage plus the latest narrow OFAC risk decision.">
        <div className="space-y-3">
          {props.sourceCoverage.map((coverage) => (
            <article
              key={coverage.id}
              className="rounded-lg border border-border/70 bg-background p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">
                  {getSourceProfile(coverage.sourceDefinitionId)?.name ??
                    coverage.sourceDefinitionId}
                </p>
                <Badge>{coverage.coverageState.replaceAll("_", " ")}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {coverage.errorSummary ?? coverage.querySummary ?? "No coverage note recorded."}
              </p>
            </article>
          ))}

          <article className="rounded-lg border border-border/70 bg-background p-4">
            <p className="text-sm font-medium">Latest policy outcome</p>
            {latestDecision ? (
              <>
                <p className="mt-2 text-sm">{latestDecision.rationale}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <Badge>{latestDecision.rating}</Badge>
                  <Badge>{latestDecision.ruleId}</Badge>
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No deterministic OFAC policy decision is available yet.
              </p>
            )}
          </article>
        </div>
      </Panel>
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

function groupFindings(findings: Finding[]) {
  const grouped = new Map<string, Finding[]>();

  for (const finding of findings) {
    const current = grouped.get(finding.category) ?? [];
    current.push(finding);
    grouped.set(finding.category, current);
  }

  return [...grouped.entries()];
}
