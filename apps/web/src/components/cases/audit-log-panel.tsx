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
    <Panel
      title="Audit log"
      count={events.length}
      collapsible
      defaultOpen={false}
    >
      <div className="h-[min(28rem,45vh)] overflow-y-auto overflow-x-hidden overscroll-y-contain [scrollbar-gutter:stable] pr-1">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events yet.</p>
        ) : (
          <ol className="space-y-1">
            {events.map((event) => (
              <li key={event.id} className="flex items-baseline gap-3 text-xs">
                <span className="shrink-0 font-heading tabular-nums text-[10px] text-muted-foreground">
                  {new Date(event.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit"
                  })}
                </span>
                <span className="min-w-0 flex-1 text-foreground">{event.summary}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {event.actorType}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Panel>
  );
}
