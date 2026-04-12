import type { ScreeningProfileSummary } from "@aml-dd/workflow";

import { Panel } from "./panel";

export function ScreeningProfileSummaryCard(props: {
  summary: ScreeningProfileSummary;
}) {
  const { summary } = props;
  const collapsedLabel = `${summary.policyVersion} · ${summary.activeSources.length} sources · ${summary.supportedJurisdictions.length} jurisdictions`;

  return (
    <Panel
      title="Screening profile"
      collapsible
      defaultOpen={true}
      collapsedLabel={collapsedLabel}
    >
      <div className="text-sm">

        {/* ── Policy strip ─────────────────────────────────────────────── */}
        <div className="pb-4">
          <div className="flex items-start justify-between gap-3">

            {/* Version + scope */}
            <div className="min-w-0 flex-1">
              <p className="font-heading text-[9px] uppercase tracking-[0.24em] text-muted-foreground">
                Policy
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="rounded-[3px] border border-border bg-muted/60 px-1.5 py-0.5 font-heading text-[11px] font-semibold tabular-nums text-foreground">
                  {summary.policyVersion}
                </span>
                {summary.scopeLabel ? (
                  <span className="font-heading text-[9px] text-muted-foreground">
                    {summary.scopeLabel}
                  </span>
                ) : null}
              </div>
              {summary.matchingMode ? (
                <p className="mt-1.5 line-clamp-1 font-heading text-[9px] leading-relaxed text-muted-foreground/70">
                  {summary.matchingMode}
                </p>
              ) : null}
            </div>

            {/* Jurisdiction chips */}
            <div className="flex shrink-0 flex-wrap justify-end gap-1 pt-5">
              {summary.supportedJurisdictions.map((j) => (
                <span
                  key={j}
                  className="rounded-[3px] border border-border bg-background px-1.5 py-0.5 font-heading text-[9px] font-bold uppercase tracking-wider text-foreground"
                >
                  {j}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Active sources ───────────────────────────────────────────── */}
        <div className="border-t border-border pt-3.5 pb-3.5">
          {/* Label row */}
          <div className="mb-2.5 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span className="font-heading text-[9px] uppercase tracking-[0.24em] text-emerald-700">
              Active sources
            </span>
            <span className="ml-auto rounded border border-border px-1 font-heading text-[9px] tabular-nums text-muted-foreground">
              {summary.activeSources.length}
            </span>
          </div>

          {/* Source rows with left accent */}
          <ul className="space-y-0 border-l-2 border-emerald-200 pl-3">
            {summary.activeSources.map((source) => (
              <li
                key={source.id}
                className="flex items-center justify-between gap-2 py-1"
              >
                <span className="text-[11px] font-semibold leading-tight text-foreground">
                  {source.name}
                </span>
                <span className="shrink-0 rounded-[3px] border border-border bg-background px-1.5 py-px font-heading text-[8px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {source.jurisdiction}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* ── Dormant sources ──────────────────────────────────────────── */}
        {summary.dormantSources.length > 0 ? (
          <div className="border-t border-dashed border-border/50 pt-3.5 pb-3.5">
            {/* Label row */}
            <div className="mb-2.5 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-border" />
              <span className="font-heading text-[9px] uppercase tracking-[0.24em] text-muted-foreground/60">
                Dormant sources
              </span>
              <span className="ml-auto rounded border border-border/50 px-1 font-heading text-[9px] tabular-nums text-muted-foreground/50">
                {summary.dormantSources.length}
              </span>
            </div>

            {/* Source rows — visually recessed */}
            <ul className="space-y-0 border-l-2 border-border/40 pl-3">
              {summary.dormantSources.map((source) => (
                <li
                  key={source.id}
                  className="flex items-center justify-between gap-2 py-1 opacity-50"
                >
                  <span className="text-[11px] leading-tight text-muted-foreground">
                    {source.name}
                  </span>
                  <span className="shrink-0 font-heading text-[8px] uppercase tracking-wider text-muted-foreground/60">
                    {source.jurisdiction}
                  </span>
                </li>
              ))}
            </ul>

            {summary.futureExpansionNote ? (
              <p className="mt-3 border-l-2 border-border/40 pl-3 font-heading text-[9px] leading-[1.5] text-muted-foreground/60">
                {summary.futureExpansionNote}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* ── Risk bands ───────────────────────────────────────────────── */}
        {summary.riskBands && summary.riskBands.length > 0 ? (
          <div className="border-t border-border pt-3.5 pb-3.5">
            <p className="mb-2 font-heading text-[9px] uppercase tracking-[0.24em] text-muted-foreground">
              Risk bands
            </p>
            <div className="flex flex-wrap gap-1.5">
              {summary.riskBands.map((band) => {
                const isHigh = /high/i.test(band);
                const isMed  = /med/i.test(band);
                const cls = isHigh
                  ? "border-red-100 bg-red-50 text-red-600"
                  : isMed
                  ? "border-amber-100 bg-amber-50 text-amber-600"
                  : "border-border bg-muted/50 text-muted-foreground";
                return (
                  <span
                    key={band}
                    className={`rounded-[3px] border px-1.5 py-0.5 font-heading text-[8px] font-semibold uppercase tracking-wider ${cls}`}
                  >
                    {band}
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* ── Categories ───────────────────────────────────────────────── */}
        {summary.categories.length > 0 ? (
          <div className="border-t border-border pt-3.5">
            <p className="mb-2 font-heading text-[9px] uppercase tracking-[0.24em] text-muted-foreground">
              Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              {summary.categories.map((category) => (
                <span
                  key={category}
                  className="rounded-[3px] border border-border bg-muted/50 px-2 py-0.5 font-heading text-[9px] uppercase tracking-wider text-foreground/70"
                >
                  {category}
                </span>
              ))}
            </div>
          </div>
        ) : null}

      </div>
    </Panel>
  );
}
