"use client";

import { useEffect, useState } from "react";

import type {
  CaseEvent,
  Finding,
  Lead,
  MatchCandidate,
  RiskDecision,
  SourceCoverage
} from "@aml-dd/contracts";
import type { ScreeningProfileSummary } from "@aml-dd/workflow";

import { AuditLogPanel } from "./audit-log-panel";
import { CaseHeader } from "./case-header";
import { DecisionPanel } from "./decision-panel";
import { IntegrationsPanel } from "./integrations-panel";
import { LeadList } from "./lead-list";
import { Panel } from "./panel";
import { ResultsOverview } from "./results-overview";
import { ReviewWorkspace } from "./review-workspace";
import { ScreeningProfileSummaryCard } from "./screening-profile-summary";

type ReviewPayload = {
  caseRecord: {
    id: string;
    mode: string;
    status: string;
  };
  primarySubject: {
    displayName: string;
    jurisdiction?: string;
  } | null;
  screeningProfile: ScreeningProfileSummary;
  workflowHeader: {
    riskLabel: string;
    stageLabel: string;
    statusLabel: string;
  };
  events: CaseEvent[];
  matchCandidates: MatchCandidate[];
  findings: Finding[];
  leads: Lead[];
  sourceCoverage: SourceCoverage[];
  riskDecisions: RiskDecision[];
};

export function CaseDetailClient(props: { caseId: string }) {
  const [data, setData] = useState<ReviewPayload | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    const load = async () => {
      const response = await fetch(`/api/cases/${props.caseId}`, {
        cache: "no-store"
      });
      const payload = (await response.json()) as ReviewPayload;
      setData(payload);
    };

    void load();
  }, [props.caseId, refreshToken]);

  if (!data) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-7xl items-center px-6 py-10">
        <p className="text-sm text-muted-foreground">Loading case review...</p>
      </main>
    );
  }

  const subjectName = data.primarySubject?.displayName ?? "Unknown subject";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-6 py-10">
      <CaseHeader
        caseId={data.caseRecord.id}
        caseStatus={data.caseRecord.status}
        subjectName={subjectName}
        riskLabel={data.workflowHeader.riskLabel}
        stageLabel={data.workflowHeader.stageLabel}
        statusLabel={data.workflowHeader.statusLabel}
        onChanged={() => {
          setRefreshToken((value) => value + 1);
        }}
      />

      <ReviewWorkspace
        left={
          <>
            <Panel title="Subject summary" subtitle="Key entity facts">
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs uppercase text-muted-foreground">Name</dt>
                  <dd>{subjectName}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-muted-foreground">Jurisdiction</dt>
                  <dd>{data.primarySubject?.jurisdiction ?? "Not provided"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-muted-foreground">Mode</dt>
                  <dd>{data.caseRecord.mode.replaceAll("_", " ")}</dd>
                </div>
              </dl>
            </Panel>
            <ScreeningProfileSummaryCard summary={data.screeningProfile} />
            <IntegrationsPanel
              subjectName={subjectName}
              jurisdiction={data.primarySubject?.jurisdiction}
            />
          </>
        }
        center={
          <ResultsOverview
            matchCandidates={data.matchCandidates}
            findings={data.findings}
            leads={data.leads}
            sourceCoverage={data.sourceCoverage}
            riskDecisions={data.riskDecisions}
          />
        }
        right={
          <>
            <DecisionPanel
              caseId={props.caseId}
              findings={data.findings}
              riskDecisions={data.riskDecisions}
              currentRiskLabel={data.workflowHeader.riskLabel}
              onChanged={() => {
                setRefreshToken((value) => value + 1);
              }}
            />
            <LeadList
              caseId={props.caseId}
              leads={data.leads}
              screeningProfile={data.screeningProfile}
              onChanged={() => {
                setRefreshToken((value) => value + 1);
              }}
            />
            <AuditLogPanel caseId={props.caseId} initialEvents={data.events} />
          </>
        }
      />
    </main>
  );
}
