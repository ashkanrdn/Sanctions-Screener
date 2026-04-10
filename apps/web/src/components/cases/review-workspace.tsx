import type { ReactNode } from "react";

export function ReviewWorkspace(props: {
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
      <div className="space-y-4">{props.left}</div>
      <div className="space-y-4">{props.center}</div>
      <div className="space-y-4">{props.right}</div>
    </section>
  );
}
