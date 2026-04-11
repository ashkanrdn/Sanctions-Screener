import { describe, expect, it, vi } from "vitest";

import {
  TavilyClient,
  createTavilyClientFromEnv
} from "../src/osint/tavily";

describe("TavilyClient", () => {
  it("sends authorized search requests", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: "aml screening",
        results: []
      })
    });

    const client = new TavilyClient({
      apiKey: "tvly-test",
      fetchFn
    });

    const result = await client.search({
      query: "aml screening",
      search_depth: "advanced",
      max_results: 3
    });

    expect(result.query).toBe("aml screening");
    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.tavily.com/search",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer tvly-test"
        })
      })
    );
  });

  it("normalizes extract requests from a string url", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: []
      })
    });

    const client = new TavilyClient({
      apiKey: "tvly-test",
      fetchFn
    });

    await client.extract("https://example.com");

    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.tavily.com/extract",
      expect.objectContaining({
        body: JSON.stringify({ urls: ["https://example.com"] })
      })
    );
  });

  it("creates a client from env", () => {
    process.env.TAVILY_API_KEY = "tvly-env";
    process.env.TAVILY_PROJECT = "risk-dd";

    const client = createTavilyClientFromEnv();

    expect(client).toBeInstanceOf(TavilyClient);
  });
});
