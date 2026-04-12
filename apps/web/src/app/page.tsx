"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

// ── Fake screening data ────────────────────────────────────────────────────
const POOL = [
  { id: "e01", name: "NOVATEK OAO",          iso: "RUS", list: "OFAC SDN", score: "0.97", risk: "HIGH" as const },
  { id: "e02", name: "SBERBANK ROSSII",       iso: "RUS", list: "EU REG",   score: "0.94", risk: "HIGH" as const },
  { id: "e03", name: "NAT BANK OF IRAN",      iso: "IRN", list: "OFAC SDN", score: "0.88", risk: "HIGH" as const },
  { id: "e04", name: "GALAXY SHIPPING LLC",   iso: "ARE", list: "—",        score: "0.22", risk: "NONE" as const },
  { id: "e05", name: "BEIJING TECH HOLD",     iso: "CHN", list: "BIS EL",   score: "0.71", risk: "MED"  as const },
  { id: "e06", name: "MERIDIAN TRADE CORP",   iso: "MLT", list: "—",        score: "0.14", risk: "NONE" as const },
  { id: "e07", name: "VOLGOTANKER JSC",       iso: "RUS", list: "UK HMT",   score: "0.89", risk: "HIGH" as const },
  { id: "e08", name: "PETROPARS LTD",         iso: "IRN", list: "OFAC SDN", score: "0.96", risk: "HIGH" as const },
  { id: "e09", name: "EASTBOUND SHIP SA",     iso: "PAN", list: "—",        score: "0.31", risk: "NONE" as const },
  { id: "e10", name: "ATLAS MINERALS GRP",    iso: "ZWE", list: "OFAC SDN", score: "0.78", risk: "MED"  as const },
  { id: "e11", name: "ALBATROS PETROLEUM",    iso: "LBY", list: "UN REG",   score: "0.83", risk: "HIGH" as const },
  { id: "e12", name: "NORDIC CARGO AS",       iso: "NOR", list: "—",        score: "0.09", risk: "NONE" as const },
];

type Entry = typeof POOL[number] & { uid: number };

let _uid = 0;
const stamp = () => _uid++;

const RISK = {
  HIGH: "text-red-600 bg-red-50 border-red-100",
  MED:  "text-amber-600 bg-amber-50 border-amber-100",
  NONE: "text-emerald-700 bg-emerald-50 border-emerald-100",
};

// ── Component ──────────────────────────────────────────────────────────────
export default function HomePage() {
  const [entries, setEntries] = useState<Entry[]>(() =>
    POOL.slice(0, 7).map(p => ({ ...p, uid: stamp() }))
  );

  useEffect(() => {
    let idx = 7;
    const t = setInterval(() => {
      const next = POOL[idx % POOL.length];
      idx++;
      setEntries(prev => [{ ...next, uid: stamp() } as Entry, ...prev].slice(0, 9));
    }, 2200);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="relative mx-auto flex min-h-[calc(100vh-44px)] w-full max-w-6xl flex-col items-start justify-center gap-12 overflow-hidden px-6 py-16 lg:flex-row lg:items-center lg:gap-16">

      {/* ── Dot grid ──────────────────────────────────────────────────── */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: "radial-gradient(circle, oklch(0.76 0.008 58 / 0.42) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      {/* ── Left: hero content ────────────────────────────────────────── */}
      <div className="flex-1 space-y-8">

        <div className="space-y-4">
          <p className="hero-label font-heading text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
            AML / Sanctions Due Diligence
          </p>

          <h1 className="hero-title text-[clamp(2.25rem,5vw,3.25rem)] font-semibold leading-[1.08] tracking-tight">
            Precision screening.
            <br />
            <span className="text-foreground/30">Zero ambiguity.</span>
          </h1>

          <p className="hero-body max-w-[26rem] text-[0.8125rem] leading-relaxed text-muted-foreground">
            Screen entities against OFAC SDN, UK HMT, and EU consolidated lists.
            Review candidates, record findings, and maintain an auditable compliance trail.
          </p>
        </div>

        <div className="hero-cta flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/cases/new">Create a case</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/cases">Open cases</Link>
          </Button>
        </div>


      </div>

      {/* ── Right: live screening feed ────────────────────────────────── */}
      <div className="hero-feed hidden w-[360px] shrink-0 lg:block">

        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-heading text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
            Screening feed
          </span>
          <span className="flex items-center gap-1.5 font-heading text-[9px] uppercase tracking-wider text-emerald-600">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            Live
          </span>
        </div>

        {/* Panel */}
        <div className="relative overflow-hidden rounded-[3px] border border-border bg-background">

          {/* Scan line */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px"
            style={{
              background: "linear-gradient(90deg, transparent 0%, oklch(0.3 0.005 58 / 0.25) 40%, oklch(0.3 0.005 58 / 0.25) 60%, transparent 100%)",
              animation: "scanline 4.5s linear infinite",
            }}
          />

          {/* Column headers */}
          <div className="grid grid-cols-[1fr_52px_44px_42px] gap-2 border-b border-border bg-muted/50 px-3 py-1.5">
            {["Entity", "List", "Score", "Risk"].map(h => (
              <span key={h} className="font-heading text-[8px] uppercase tracking-[0.22em] text-muted-foreground">
                {h}
              </span>
            ))}
          </div>

          {/* Rows */}
          <div>
            {entries.map((e, i) => (
              <div
                key={e.uid}
                className="grid grid-cols-[1fr_52px_44px_42px] items-center gap-2 border-b border-border/40 px-3 py-2 last:border-0"
                style={
                  i === 0
                    ? { animation: "rowIn 0.38s cubic-bezier(0.16,1,0.3,1) forwards", opacity: 0 }
                    : { opacity: Math.max(0.28, 1 - i * 0.1) }
                }
              >
                <div className="min-w-0">
                  <div className="truncate font-heading text-[10px] font-medium">{e.name}</div>
                  <div className="font-heading text-[8px] text-muted-foreground">{e.iso}</div>
                </div>
                <div className="font-heading text-[9px] text-muted-foreground">{e.list}</div>
                <div className="font-heading text-[11px] font-semibold tabular-nums">{e.score}</div>
                <div>
                  <span className={`inline-block rounded-[2px] border px-1 py-px font-heading text-[7px] font-bold uppercase tracking-wider ${RISK[e.risk]}`}>
                    {e.risk}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-2 font-heading text-[8px] uppercase tracking-[0.18em] text-muted-foreground/35">
          Illustrative — not real data
        </p>
      </div>

    </main>
  );
}
