import type { ScreeningProfileSummary } from "@aml-dd/workflow";

import { Panel } from "./panel";

export function ScreeningProfileSummaryCard(props: {
  summary: ScreeningProfileSummary;
}) {
  return (
    <Panel
      title="Screening profile"
      subtitle="Visible policy and matching context for analyst review."
    >
      <div className="space-y-4 text-sm">
        <div>
          <p className="text-xs uppercase text-muted-foreground">Policy</p>
          <p>{props.summary.policyVersion}</p>
          <p className="mt-1 text-sm text-muted-foreground">{props.summary.scopeLabel}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">Jurisdictions</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {props.summary.supportedJurisdictions.map((jurisdiction) => (
              <span
                key={jurisdiction}
                className="rounded-full border border-border px-2 py-1 text-xs"
              >
                {jurisdiction}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">Active sources</p>
          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
            {props.summary.activeSources.map((source) => (
              <li key={source.id}>
                <p className="font-medium text-foreground">{source.name}</p>
                <p className="text-xs uppercase tracking-wide">{source.jurisdiction}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">Dormant expansion sources</p>
          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
            {props.summary.dormantSources.map((source) => (
              <li key={source.id}>
                <p className="font-medium text-foreground">{source.name}</p>
                <p className="text-xs uppercase tracking-wide">{source.jurisdiction}</p>
              </li>
            ))}
          </ul>
          {props.summary.futureExpansionNote ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {props.summary.futureExpansionNote}
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">Categories</p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {props.summary.categories.map((category) => (
              <li key={category}>{category}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">Match policy</p>
          <p className="text-sm text-muted-foreground">{props.summary.matchingMode}</p>
        </div>
      </div>
    </Panel>
  );
}
