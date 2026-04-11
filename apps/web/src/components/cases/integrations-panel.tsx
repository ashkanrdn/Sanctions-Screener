"use client";

import { useEffect, useState } from "react";

import type { TavilySearchResponse } from "@aml-dd/connectors";

import { Button } from "@/components/ui/button";

import { Panel } from "./panel";

type IntegrationStatus = {
  tavilyConfigured: boolean;
  redisMemoryConfigured: boolean;
};

export function IntegrationsPanel(props: {
  subjectName: string;
  jurisdiction?: string;
}) {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<TavilySearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      const response = await fetch("/api/integrations/status");
      const payload = (await response.json()) as IntegrationStatus;
      setStatus(payload);
    };

    void load();
  }, []);

  async function runTavilySearch() {
    setLoading(true);
    setMessage(null);
    setResults(null);

    const response = await fetch("/api/integrations/tavily/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        query: `${props.subjectName} ${props.jurisdiction ?? ""} sanctions ownership`,
        search_depth: "basic",
        topic: "general",
        max_results: 3
      })
    });

    const payload = (await response.json()) as TavilySearchResponse & {
      error?: string;
    };

    if (!response.ok) {
      setMessage(payload.error ?? "Tavily search failed.");
      setLoading(false);
      return;
    }

    setResults(payload);
    setLoading(false);
  }

  return (
    <Panel
      title="Integrations"
      subtitle="Runtime status for Tavily and Redis Agent Memory."
    >
      <div className="space-y-4 text-sm">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span>Tavily</span>
            <span className="text-muted-foreground">
              {status?.tavilyConfigured ? "Configured" : "Not configured"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Redis Agent Memory</span>
            <span className="text-muted-foreground">
              {status?.redisMemoryConfigured ? "Configured" : "Not configured"}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void runTavilySearch();
            }}
            disabled={loading}
          >
            {loading ? "Searching Tavily..." : "Run Tavily search"}
          </Button>

          {message ? (
            <p className="text-xs text-muted-foreground">{message}</p>
          ) : null}

          {results ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Returned {results.results.length} result(s)
              </p>
              {results.results.slice(0, 3).map((result) => (
                <article
                  key={result.url}
                  className="rounded-lg border border-border/70 bg-background p-3"
                >
                  <h3 className="text-sm font-medium">{result.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{result.url}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {result.content}
                  </p>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
