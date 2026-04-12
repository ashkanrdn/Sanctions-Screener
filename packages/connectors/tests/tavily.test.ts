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

  it("creates and polls a research task using Tavily's async research API", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          request_id: "rq-123",
          status: "pending"
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          request_id: "rq-123",
          status: "completed",
          content: "Research summary",
          sources: [
            {
              title: "Result 1",
              url: "https://example.com/result-1",
              content: "Source content",
              score: 0.91
            }
          ]
        })
      });

    const client = new TavilyClient({
      apiKey: "tvly-test",
      project: "risk-dd",
      fetchFn
    });

    const result = await client.research({
      input: "Igor Sechin sanctions investigation",
      model: "mini"
    });

    expect(fetchFn).toHaveBeenNthCalledWith(
      1,
      "https://api.tavily.com/research",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer tvly-test",
          "X-Project-ID": "risk-dd"
        }),
        body: JSON.stringify({
          input: "Igor Sechin sanctions investigation",
          model: "mini"
        })
      })
    );
    expect(fetchFn).toHaveBeenNthCalledWith(
      2,
      "https://api.tavily.com/research/rq-123",
      expect.objectContaining({
        method: "GET"
      })
    );
    expect(result.answer).toBe("Research summary");
    expect(result.results).toHaveLength(1);
    expect(result.results?.[0]?.title).toBe("Result 1");
  });

  it("includes Tavily error payloads in thrown errors", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      statusText: "Unprocessable Entity",
      text: async () => '{"detail":"input is required"}'
    });

    const client = new TavilyClient({
      apiKey: "tvly-test",
      fetchFn
    });

    await expect(
      client.research({
        input: "Roman Abramovich sanctions",
        model: "mini"
      })
    ).rejects.toThrow(
      'Tavily request failed with 422 Unprocessable Entity on /research: {"detail":"input is required"}'
    );
  });

  it("reports the last observed Tavily status when a research task times out", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          request_id: "rq-timeout",
          status: "pending"
        })
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          request_id: "rq-timeout",
          status: "pending",
          response_time: 17.2
        })
      });

    const client = new TavilyClient({
      apiKey: "tvly-test",
      fetchFn,
      researchPollAttempts: 2,
      researchPollDelayMs: 1
    });

    await expect(
      client.research({
        input: "saipa sanctions OFAC",
        model: "mini"
      })
    ).rejects.toThrow(
      "Tavily research task rq-timeout did not complete after 2 poll attempts (2ms wait budget). Last status: pending, Tavily response_time: 17.2."
    );
  });
});
