import "./load-env";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import { ZodError } from "zod";
import { createTavilyClientFromEnv } from "@aml-dd/connectors";
import { getAgentRuntimeConfig, shouldUseGoogle } from "@aml-dd/agents";
import { createRedisAgentMemoryClientFromEnv } from "@aml-dd/memory";
import {
  archiveCase,
  applyLeadAction,
  applyFindingDisposition,
  createCaseFromInput,
  getCaseReviewData,
  getReviewSummary,
  listCaseEvents,
  listCases,
  startCase,
  cancelCase,
  submitAnalystReviewDecision
} from "../../web/src/server/cases/service";
import {
  createReport,
  getCaseById,
  getCaseSubjectById,
  getLatestInvestigationReport,
  getLatestReport,
  prisma
} from "@aml-dd/db";

import { generateCaseReport } from "./jobs/report-generator";
import { createFinalHtmlReport } from "./jobs/final-html-report-generator";
import { executeDeepInvestigation } from "./jobs/investigation-executor";

import type { PrismaDb } from "../../web/src/server/cases/serializers";

const apiOrigin = "http://127.0.0.1:4010";

export function startApiServer(options: {
  db?: PrismaDb;
  host?: string;
  port?: number;
} = {}) {
  const db = options.db ?? prisma;
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 4010;

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", apiOrigin);
      const method = request.method ?? "GET";

      if (method === "GET" && url.pathname === "/cases") {
        return writeJson(response, 200, { cases: await listCases(db) });
      }

      if (method === "GET" && url.pathname === "/integrations/status") {
        return writeJson(response, 200, {
          tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
          redisMemoryConfigured: Boolean(process.env.REDIS_MEMORY_BASE_URL),
          geminiConfigured: shouldUseGoogle(getAgentRuntimeConfig(), process.env)
        });
      }

      if (method === "POST" && url.pathname === "/cases") {
        const body = await readJson(request);
        return writeJson(response, 201, await createCaseFromInput(body, db));
      }

      const detailMatch = url.pathname.match(/^\/cases\/([^/]+)$/);
      if (method === "GET" && detailMatch) {
        const caseId = detailMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const data = await getCaseReviewData(caseId, db);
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

        return writeJson(response, 200, { caseRecord: await startCase(caseId, db) });
      }

      const cancelMatch = url.pathname.match(/^\/cases\/([^/]+)\/cancel$/);
      if (method === "POST" && cancelMatch) {
        const caseId = cancelMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, {
          caseRecord: await cancelCase(caseId, db)
        });
      }

      const archiveMatch = url.pathname.match(/^\/cases\/([^/]+)\/archive$/);
      if (method === "POST" && archiveMatch) {
        const caseId = archiveMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, {
          caseRecord: await archiveCase(caseId, db)
        });
      }

      const eventsMatch = url.pathname.match(/^\/cases\/([^/]+)\/events$/);
      if (method === "GET" && eventsMatch) {
        const caseId = eventsMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        return writeJson(response, 200, {
          events: await listCaseEvents(caseId, db)
        });
      }

      const summaryMatch = url.pathname.match(/^\/cases\/([^/]+)\/review-summary$/);
      if (method === "GET" && summaryMatch) {
        const caseId = summaryMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const summary = await getReviewSummary(caseId, db);
        if (!summary) {
          return writeJson(response, 404, { error: "Case not found" });
        }

        return writeJson(response, 200, summary);
      }

      const findingDispositionMatch = url.pathname.match(
        /^\/cases\/([^/]+)\/findings\/([^/]+)\/disposition$/
      );
      if (method === "POST" && findingDispositionMatch) {
        const caseId = findingDispositionMatch[1];
        const findingId = findingDispositionMatch[2];
        if (!caseId || !findingId) {
          return writeJson(response, 400, { error: "Missing case id or finding id" });
        }

        const body = await readJson(request);
        return writeJson(
          response,
          200,
          await applyFindingDisposition(caseId, findingId, body, db)
        );
      }

      const leadActionMatch = url.pathname.match(
        /^\/cases\/([^/]+)\/leads\/([^/]+)\/action$/
      );
      if (method === "POST" && leadActionMatch) {
        const caseId = leadActionMatch[1];
        const leadId = leadActionMatch[2];
        if (!caseId || !leadId) {
          return writeJson(response, 400, { error: "Missing case id or lead id" });
        }

        const body = await readJson(request);
        return writeJson(response, 200, await applyLeadAction(caseId, leadId, body, db));
      }

      const analystReviewMatch = url.pathname.match(/^\/cases\/([^/]+)\/analyst-review$/);
      if (method === "POST" && analystReviewMatch) {
        const caseId = analystReviewMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const body = await readJson(request);
        return writeJson(
          response,
          200,
          await submitAnalystReviewDecision(caseId, body, db)
        );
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

      const reportsPostMatch = url.pathname.match(/^\/cases\/([^/]+)\/reports$/);
      if (method === "POST" && reportsPostMatch) {
        const caseId = reportsPostMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }
        const report = await generateCaseReport(db as never, caseId);
        const created = await createReport(db as never, report);
        return writeJson(response, 201, created);
      }

      const reportsLatestMatch = url.pathname.match(/^\/cases\/([^/]+)\/reports\/latest$/);
      if (method === "GET" && reportsLatestMatch) {
        const caseId = reportsLatestMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }
        const report = await getLatestReport(db as never, caseId);
        if (!report) {
          return writeJson(response, 404, { error: "No report found" });
        }
        return writeJson(response, 200, report);
      }

      const investigationReportsPostMatch = url.pathname.match(
        /^\/cases\/([^/]+)\/investigation-reports$/
      );
      if (method === "POST" && investigationReportsPostMatch) {
        const caseId = investigationReportsPostMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const caseRecord = await getCaseById(db as never, caseId);
        if (!caseRecord) {
          return writeJson(response, 404, { error: "Case not found" });
        }

        const subject = await getCaseSubjectById(db as never, caseRecord.primarySubjectId);
        if (!subject) {
          return writeJson(response, 404, { error: "Primary subject not found" });
        }

        await executeDeepInvestigation(db as never, caseId, subject);
        const report = await getLatestInvestigationReport(db as never, caseId);

        if (!report) {
          return writeJson(response, 202, {
            caseId,
            status: "no_report_generated"
          });
        }

        return writeJson(response, 201, report);
      }

      const finalHtmlReportMatch = url.pathname.match(/^\/cases\/([^/]+)\/final-html-report$/);
      if (method === "POST" && finalHtmlReportMatch) {
        const caseId = finalHtmlReportMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        try {
          const report = await createFinalHtmlReport(db as never, caseId);
          return writeJson(response, 200, report);
        } catch (error) {
          if (
            error instanceof Error &&
            error.message ===
              "Final HTML reports are only available after analyst review is complete."
          ) {
            return writeJson(response, 409, { error: error.message });
          }

          throw error;
        }
      }

      const investigationReportsLatestMatch = url.pathname.match(
        /^\/cases\/([^/]+)\/investigation-reports\/latest$/
      );
      if (method === "GET" && investigationReportsLatestMatch) {
        const caseId = investigationReportsLatestMatch[1];
        if (!caseId) {
          return writeJson(response, 400, { error: "Missing case id" });
        }

        const report = await getLatestInvestigationReport(db as never, caseId);
        if (!report) {
          return writeJson(response, 404, { error: "No investigation report found" });
        }

        return writeJson(response, 200, report);
      }

      return writeJson(response, 404, { error: "Not found" });
    } catch (error) {
      if (error instanceof ZodError) {
        const issue = error.issues[0];
        const message = issue
          ? `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`
          : "Validation failed";
        return writeJson(response, 400, { error: message, issues: error.issues });
      }
      return writeJson(response, 500, {
        error: error instanceof Error ? error.message : "Internal server error"
      });
    }
  });

  server.listen(port, host, () => {
    console.log(`[worker-api] listening on http://${host}:${port}`);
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
