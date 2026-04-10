"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type CaseListItem = {
  id: string;
  name: string;
  status: string;
  mode: string;
  riskLabel: string;
  stageLabel: string;
  updatedAt: string;
};

export function CasesListClient() {
  const [cases, setCases] = useState<CaseListItem[]>([]);

  useEffect(() => {
    const load = async () => {
      const response = await fetch("/api/cases", { cache: "no-store" });
      const payload = (await response.json()) as { cases: CaseListItem[] };
      setCases(payload.cases ?? []);
    };

    void load();
  }, []);

  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 border-b border-border px-4 py-3 text-xs uppercase text-muted-foreground">
        <span>Case</span>
        <span>Status</span>
        <span>Risk</span>
        <span>Updated</span>
      </div>
      {cases.length === 0 ? (
        <div className="px-4 py-10 text-sm text-muted-foreground">
          No cases yet. Create the first one to review the workflow shell.
        </div>
      ) : (
        cases.map((item) => (
          <Link
            key={item.id}
            href={`/cases/${item.id}`}
            className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-4 py-4 text-sm transition-colors hover:bg-muted/30"
          >
            <span>{item.name}</span>
            <span className="capitalize">{item.status.replaceAll("_", " ")}</span>
            <span>{item.riskLabel}</span>
            <span>{new Date(item.updatedAt).toLocaleString()}</span>
          </Link>
        ))
      )}
    </section>
  );
}
