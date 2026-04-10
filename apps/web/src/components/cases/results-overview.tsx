import { Panel } from "./panel";

export function ResultsOverview(props: {
  groups: Array<{
    title: string;
    description: string;
    count: number;
  }>;
}) {
  return (
    <Panel
      title="Review results"
      subtitle="Decision-critical results first, lower-level detail later."
    >
      <div className="space-y-3">
        {props.groups.map((group) => (
          <article
            key={group.title}
            className="rounded-lg border border-border/70 bg-background p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">{group.title}</h3>
              <span className="rounded-full border border-border px-2 py-1 text-xs">
                {group.count}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{group.description}</p>
            {group.count === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                No records yet. This section will fill as workflow phases complete.
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </Panel>
  );
}
