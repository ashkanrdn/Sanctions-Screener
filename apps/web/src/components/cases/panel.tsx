"use client";

import { useState, type ReactNode } from "react";

import { ChevronDown } from "lucide-react";

export function Panel(props: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  count?: number | string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Shown inline next to title when panel is collapsed. */
  collapsedLabel?: string;
}) {
  const isCollapsible = props.collapsible === true;
  const [open, setOpen] = useState(props.defaultOpen ?? true);

  const countBadge =
    props.count !== undefined ? (
      <span className="rounded border border-border px-1.5 font-heading text-[10px] leading-5 text-muted-foreground">
        {props.count}
      </span>
    ) : null;

  if (isCollapsible) {
    return (
      <section className="rounded-xl border border-border bg-card shadow-sm">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <h2 className="shrink-0 text-sm font-semibold tracking-tight">{props.title}</h2>
            {countBadge}
            {!open && props.collapsedLabel ? (
              <span className="truncate text-xs text-muted-foreground">
                {props.collapsedLabel}
              </span>
            ) : null}
          </div>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
        <div
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="border-t border-border px-4 pb-4 pt-3">
              {props.subtitle ? (
                <p className="mb-3 text-xs text-muted-foreground">{props.subtitle}</p>
              ) : null}
              {props.children}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 space-y-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight">{props.title}</h2>
          {countBadge}
        </div>
        {props.subtitle ? (
          <p className="text-xs text-muted-foreground">{props.subtitle}</p>
        ) : null}
      </div>
      {props.children}
    </section>
  );
}
