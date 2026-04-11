"use client";

import { useEffect, useState } from "react";

import type { CaseEvent } from "@aml-dd/contracts";
import type { ScreeningProfileSummary } from "@aml-dd/workflow";

import { AuditLogPanel } from "./audit-log-panel";
import { CaseHeader } from "./case-header";
import { IntegrationsPanel } from "./integrations-panel";
import { Panel } from "./panel";
import { ResultsOverview } from "./results-overview";
import { ReviewWorkspace } from "./review-workspace";
import { ScreeningProfileSummaryCard } from "./screening-profile-summary";

type ReviewPayload = {
  caseRecord: {
    id: string;
    mode: string;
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
  groupedResults: Array<{
    title: string;
    description: string;
    count: number;
  }>;
};

export function CaseDetailClient(props: { caseId: string }) {
  const [data, setData] = useState<ReviewPayload | null>(null);

  useEffect(() => {
    const load = async () => {
      const response = await fetch(`/api/cases/${props.caseId}`, {
        cache: "no-store"
      });
      const payload = (await response.json()) as ReviewPayload;
      setData(payload);
    };

    void load();
  }, [props.caseId]);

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
        subjectName={subjectName}
        riskLabel={data.workflowHeader.riskLabel}
        stageLabel={data.workflowHeader.stageLabel}
        statusLabel={data.workflowHeader.statusLabel}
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
        center={<ResultsOverview groups={data.groupedResults} />}
        right={<AuditLogPanel caseId={props.caseId} initialEvents={data.events} />}
      />
    </main>
  );
}
