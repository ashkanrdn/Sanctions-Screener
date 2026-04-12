import type { ReactNode } from "react";

export function ReviewWorkspace(props: {
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
}) {
  return (
    <section className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
      {/* Left — supplementary context: tight grouping, clearly secondary */}
      <div className="space-y-3">{props.left}</div>
      {/* Center — primary evidence: generous spacing, dominant column */}
      <div className="space-y-4">{props.center}</div>
      {/* Right — actions & log: tighter rhythm, ready-to-act */}
      <div className="space-y-3">{props.right}</div>
    </section>
  );
}
