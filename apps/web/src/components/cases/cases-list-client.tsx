"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { riskBadgeClass } from "@/lib/risk";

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
    <section className="rounded-xl border border-border bg-card">
      <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 border-b border-border px-4 py-3">
        <span className="font-heading text-[10px] uppercase tracking-wider text-muted-foreground">
          Case
        </span>
        <span className="font-heading text-[10px] uppercase tracking-wider text-muted-foreground">
          Status
        </span>
        <span className="font-heading text-[10px] uppercase tracking-wider text-muted-foreground">
          Risk
        </span>
        <span className="font-heading text-[10px] uppercase tracking-wider text-muted-foreground">
          Updated
        </span>
      </div>
      {cases.length === 0 ? (
        <div className="px-4 py-12 text-sm text-muted-foreground">
          No cases yet.{" "}
          <Link
            href="/cases/new"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Create the first one
          </Link>
          .
        </div>
      ) : (
        cases.map((item) => (
          <Link
            key={item.id}
            href={`/cases/${item.id}`}
            className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center gap-4 border-b border-border/50 px-4 py-3.5 text-sm transition-colors last:border-0 hover:bg-muted/20"
          >
            <span className="font-medium">{item.name}</span>
            <span className="text-xs capitalize text-muted-foreground">
              {item.status.replaceAll("_", " ")}
            </span>
            <span>
              <span
                className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${riskBadgeClass(item.riskLabel)}`}
              >
                {item.riskLabel}
              </span>
            </span>
            <span className="font-heading text-xs text-muted-foreground">
              {new Date(item.updatedAt).toLocaleString()}
            </span>
          </Link>
        ))
      )}
    </section>
  );
}
