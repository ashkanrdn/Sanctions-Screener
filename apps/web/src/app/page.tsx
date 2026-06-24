"use client";

import { Check, Copy, KeyRound, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  BYO_CREDENTIAL_FIELDS,
  buildByoEnvBlock,
  readByoCredentials,
  type ByoCredentialId,
  type ByoCredentialState,
  writeByoCredentials
} from "@/lib/byo-credentials";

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
  const [accessKeys, setAccessKeys] = useState<ByoCredentialState>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let idx = 7;
    const t = setInterval(() => {
      const next = POOL[idx % POOL.length];
      idx++;
      setEntries(prev => [{ ...next, uid: stamp() } as Entry, ...prev].slice(0, 9));
    }, 2200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setAccessKeys(readByoCredentials());
  }, []);

  const configuredCount = BYO_CREDENTIAL_FIELDS.filter((item) =>
    accessKeys[item.id]?.trim()
  ).length;

  const envBlock = buildByoEnvBlock(accessKeys);

  function updateAccessKey(id: ByoCredentialId, value: string) {
    const next = { ...accessKeys, [id]: value };
    setAccessKeys(next);
    writeByoCredentials(next);
    setCopied(false);
  }

  async function copyEnvBlock() {
    await window.navigator.clipboard.writeText(envBlock);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: "radial-gradient(circle, oklch(0.76 0.008 58 / 0.42) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      <section className="mx-auto flex min-h-[calc(100vh-44px)] w-full max-w-6xl flex-col items-start justify-center gap-12 px-6 py-16 lg:flex-row lg:items-center lg:gap-16">
        <div className="flex-1 space-y-8">

          <div className="space-y-4">
            <p className="hero-label font-heading text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
              AML / Sanctions Due Diligence
            </p>

            <h1 className="hero-title text-4xl font-semibold leading-[1.08] sm:text-5xl">
              Precision screening.
              <br />
              <span className="text-foreground/30">No hosted secrets.</span>
            </h1>

            <p className="hero-body max-w-[28rem] text-[0.8125rem] leading-relaxed text-muted-foreground">
              A presentable AML due diligence workspace for screening entities,
              reviewing candidates, recording findings, and handing off an auditable
              compliance trail. The public preview runs without bundled provider keys.
            </p>
          </div>

          <div className="hero-cta flex flex-wrap gap-3">
            <Button asChild>
              <a href="#bring-your-own-key">
                <KeyRound className="h-4 w-4" />
                Configure access
              </a>
            </Button>
            <Button asChild variant="outline">
              <Link href="/cases">Open workspace</Link>
            </Button>
          </div>


        </div>

        <div className="hero-feed hidden w-[360px] shrink-0 lg:block">

          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-heading text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
              Screening feed
            </span>
            <span className="flex items-center gap-1.5 font-heading text-[9px] uppercase tracking-wider text-emerald-600">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Demo live
            </span>
          </div>

          <div className="relative overflow-hidden rounded-[3px] border border-border bg-background">

            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px"
              style={{
                background: "linear-gradient(90deg, transparent 0%, oklch(0.3 0.005 58 / 0.25) 40%, oklch(0.3 0.005 58 / 0.25) 60%, transparent 100%)",
                animation: "scanline 4.5s linear infinite",
              }}
            />

            <div className="grid grid-cols-[1fr_52px_44px_42px] gap-2 border-b border-border bg-muted/50 px-3 py-1.5">
              {["Entity", "List", "Score", "Risk"].map(h => (
                <span key={h} className="font-heading text-[8px] uppercase tracking-[0.22em] text-muted-foreground">
                  {h}
                </span>
              ))}
            </div>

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
            Illustrative - not real data
          </p>
        </div>
      </section>

      <section
        id="bring-your-own-key"
        className="mx-auto grid w-full max-w-6xl gap-6 px-6 pb-10 lg:grid-cols-[0.9fr_1.1fr]"
      >
        <div className="rounded-lg border border-border bg-background/95 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="space-y-2">
              <p className="font-heading text-[10px] uppercase tracking-[0.24em] text-muted-foreground">
                Bring your own keys
              </p>
              <h2 className="text-2xl font-semibold leading-tight">
                Use the preview without us hosting provider secrets.
              </h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Paste provider keys here for a local browser handoff, or copy the
                generated env block into your own Vercel project. The public demo
                does not ship with Tavily, Gemini, registry, or memory credentials.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-md border border-border bg-muted/35 p-3">
              <div className="font-heading text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Keys
              </div>
              <div className="mt-1 text-lg font-semibold">{configuredCount}/4</div>
            </div>
            <div className="rounded-md border border-border bg-muted/35 p-3">
              <div className="font-heading text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Storage
              </div>
              <div className="mt-1 text-lg font-semibold">Local</div>
            </div>
            <div className="rounded-md border border-border bg-muted/35 p-3">
              <div className="font-heading text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Demo
              </div>
              <div className="mt-1 text-lg font-semibold">Ready</div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-background p-5 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            {BYO_CREDENTIAL_FIELDS.map((item) => (
              <label key={item.id} className="space-y-2">
                <span className="flex items-center justify-between gap-3 text-sm font-medium">
                  {item.label}
                  <span className="font-heading text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                    {item.env}
                  </span>
                </span>
                <input
                  type="password"
                  value={accessKeys[item.id] ?? ""}
                  onChange={(event) => updateAccessKey(item.id, event.target.value)}
                  placeholder={item.placeholder}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span className="block text-xs text-muted-foreground">
                  {item.detail}
                </span>
              </label>
            ))}
          </div>

          <div className="mt-5 rounded-md border border-border bg-muted/40 p-3">
            <pre className="overflow-x-auto text-xs leading-5 text-muted-foreground">
              {envBlock || "TAVILY_API_KEY=\nGEMINI_API_KEY=\nCOMPANIES_HOUSE_API_KEY=\nOPENCORPORATES_API_KEY="}
            </pre>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={() => void copyEnvBlock()}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy env block"}
            </Button>
            <Button asChild variant="outline">
              <Link href="/cases">Open workspace</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-16">
        <div className="rounded-lg border border-border bg-background p-5">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-sky-200 bg-sky-50 text-sky-700">
                <Mail className="h-4 w-4" />
              </div>
              <div className="space-y-1.5">
                <p className="font-heading text-[10px] uppercase tracking-[0.24em] text-muted-foreground">
                  Contact
                </p>
                <h2 className="text-2xl font-semibold leading-tight">
                  Talk to the developers.
                </h2>
                <p className="text-sm text-muted-foreground">
                  Bring product, integration, or deployment questions directly to
                  the people building the system.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild variant="outline">
                <a href="mailto:ashkan.rdn@gmail.com">
                  <Mail className="h-4 w-4" />
                  ashkan.rdn@gmail.com
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href="mailto:amir@sanctrust.com">
                  <Mail className="h-4 w-4" />
                  amir@sanctrust.com
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

    </main>
  );
}
