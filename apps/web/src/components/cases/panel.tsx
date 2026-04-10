import type { ReactNode } from "react";

export function Panel(props: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-4 space-y-1">
        <h2 className="text-sm font-semibold tracking-tight">{props.title}</h2>
        {props.subtitle ? (
          <p className="text-xs text-muted-foreground">{props.subtitle}</p>
        ) : null}
      </div>
      {props.children}
    </section>
  );
}
