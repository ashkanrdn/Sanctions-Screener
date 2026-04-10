"use client";

import { useEffect, useState } from "react";

import type { CaseEvent } from "@aml-dd/contracts";

import { Panel } from "./panel";

export function AuditLogPanel(props: {
  caseId: string;
  initialEvents: CaseEvent[];
}) {
  const [events, setEvents] = useState(props.initialEvents);

  useEffect(() => {
    const source = new EventSource(`/api/cases/${props.caseId}/events/stream`);

    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as CaseEvent[];
        setEvents(parsed);
      } catch {
        // Ignore malformed events in the review shell.
      }
    };

    return () => {
      source.close();
    };
  }, [props.caseId]);

  return (
    <Panel title="Audit log" subtitle="System and analyst actions">
      <div className="space-y-3">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events yet.</p>
        ) : (
          events.map((event) => (
            <article
              key={event.id}
              className="rounded-lg border border-border/70 bg-background p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">{event.summary}</p>
                <span className="text-[11px] text-muted-foreground">
                  {new Date(event.createdAt).toLocaleTimeString()}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                <span>{event.actorType}</span>
                <span>{event.eventType}</span>
              </div>
            </article>
          ))
        )}
      </div>
    </Panel>
  );
}
