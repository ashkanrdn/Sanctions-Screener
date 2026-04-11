import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import { createTavilyClientFromEnv } from "@aml-dd/connectors";
import { createRedisAgentMemoryClientFromEnv } from "@aml-dd/memory";
import {
  createCaseFromInput,
  getCaseReviewData,
  getReviewSummary,
  listCaseEvents,
  listCases,
  startCase,
  cancelCase
} from "../../web/src/server/cases/service";

const apiOrigin = "http://127.0.0.1:4010";

export function startApiServer() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", apiOrigin);
      const method = request.method ?? "GET";

      if (method === "GET" && url.pathname === "/cases") {
        return writeJson(response, 200, { cases: await listCases() });
      }

      if (method === "GET" && url.pathname === "/integrations/status") {
        return writeJson(response, 200, {
          tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
          redisMemoryConfigured: Boolean(process.env.REDIS_MEMORY_BASE_URL)
        });
      }

      if (method === "POST" && url.pathname === "/cases") {
        const body = await readJson(request);
        return writeJson(response, 201, await createCaseFromInput(body));
      }

      const detailMatch = url.pathname.match(/^\/cases\/([^/]+)$/);
      if (method === "GET" && detailMatch) {
        const caseId = detailMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const data = await getCaseReviewData(caseId);
        if (!data) {
          return writeJson(response, 404, { error: "Case not found" });
        }

        return writeJson(response, 200, data);
      }

      const startMatch = url.pathname.match(/^\/cases\/([^/]+)\/start$/);
      if (method === "POST" && startMatch) {
        const caseId = startMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, { caseRecord: await startCase(caseId) });
      }

      const cancelMatch = url.pathname.match(/^\/cases\/([^/]+)\/cancel$/);
      if (method === "POST" && cancelMatch) {
        const caseId = cancelMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, {
          caseRecord: await cancelCase(caseId)
        });
      }

      const eventsMatch = url.pathname.match(/^\/cases\/([^/]+)\/events$/);
      if (method === "GET" && eventsMatch) {
        const caseId = eventsMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, {
          events: await listCaseEvents(caseId)
        });
      }

      const summaryMatch = url.pathname.match(/^\/cases\/([^/]+)\/review-summary$/);
      if (method === "GET" && summaryMatch) {
        const caseId = summaryMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const summary = await getReviewSummary(caseId);
        if (!summary) {
          return writeJson(response, 404, { error: "Case not found" });
        }

        return writeJson(response, 200, summary);
      }

      if (method === "POST" && url.pathname === "/integrations/tavily/search") {
        if (!process.env.TAVILY_API_KEY) {
          return writeJson(response, 503, {
            error: "TAVILY_API_KEY is not configured."
          });
        }

        const client = createTavilyClientFromEnv();
        const body = await readJson(request);
        const result = await client.search(body as never);
        return writeJson(response, 200, result);
      }

      if (method === "POST" && url.pathname === "/integrations/tavily/extract") {
        if (!process.env.TAVILY_API_KEY) {
          return writeJson(response, 503, {
            error: "TAVILY_API_KEY is not configured."
          });
        }

        const client = createTavilyClientFromEnv();
        const body = await readJson(request);
        const result = await client.extract(body as never);
        return writeJson(response, 200, result);
      }

      if (method === "GET" && url.pathname === "/integrations/memory/health") {
        if (!process.env.REDIS_MEMORY_BASE_URL) {
          return writeJson(response, 503, {
            error: "REDIS_MEMORY_BASE_URL is not configured."
          });
        }

        const client = createRedisAgentMemoryClientFromEnv();
        const result = await client.health();
        return writeJson(response, 200, result);
      }

      if (method === "POST" && url.pathname === "/integrations/memory/search") {
        if (!process.env.REDIS_MEMORY_BASE_URL) {
          return writeJson(response, 503, {
            error: "REDIS_MEMORY_BASE_URL is not configured."
          });
        }

        const client = createRedisAgentMemoryClientFromEnv();
        const body = await readJson(request);
        const result = await client.searchLongTermMemory(body as never);
        return writeJson(response, 200, result);
      }

      return writeJson(response, 404, { error: "Not found" });
    } catch (error) {
      return writeJson(response, 500, {
        error: error instanceof Error ? error.message : "Internal server error"
      });
    }
  });

  server.listen(4010, "127.0.0.1", () => {
    console.log("[worker-api] listening on http://127.0.0.1:4010");
  });

  return server;
}

function writeJson(
  response: ServerResponse<IncomingMessage>,
  status: number,
  body: unknown
) {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage) {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  const payload = Buffer.concat(chunks).toString("utf8");
  return payload ? JSON.parse(payload) : {};
}
