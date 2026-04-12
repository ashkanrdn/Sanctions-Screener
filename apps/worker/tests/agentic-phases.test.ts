import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCase, createCaseSubject, createTestPrisma } from "@aml-dd/db";

import { executeCasePhase } from "../src/jobs/sanctions-executor";

describe("agentic workflow phases", () => {
  let prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"];
  let cleanup: Awaited<ReturnType<typeof createTestPrisma>>["cleanup"];

  beforeEach(async () => {
    const testDb = await createTestPrisma();
    prisma = testDb.prisma;
    cleanup = testDb.cleanup;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    delete process.env.TAVILY_API_KEY;
    delete process.env.TAVILY_PROJECT;
    await cleanup();
  });

  it("writes merged search plans during identity preparation and uses them in screening coverage", async () => {
    const setup = await createCaseWithSubject(prisma, {
      displayName: "Acme Limited",
      entityType: "organization",
      jurisdiction: "GB"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "identity_variant_preparation",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    const identityEvent = await prisma.caseEvent.findFirst({
      where: {
        caseId: setup.caseId,
        eventType: "identity_variants_prepared"
      },
      orderBy: { createdAt: "desc" }
    });

    expect(identityEvent).toBeTruthy();
    const payload = identityEvent?.payload as Record<string, unknown>;
    expect(Array.isArray(payload.mergedVariants)).toBe(true);
    expect((payload.mergedVariants as string[])).toContain("Acme");
    expect(payload.searchPlan).toBeTruthy();

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "core_sanctions_screening",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    const coverage = await prisma.sourceCoverage.findMany({
      where: { caseId: setup.caseId }
    });

    expect(coverage.some((row) => JSON.stringify(row.variantsUsed).includes("Acme"))).toBe(
      true
    );
  });

  it("surfaces high-conviction OFAC person mismatches during screening", async () => {
    const setup = await createCaseWithSubject(prisma, {
      displayName: "Alisher Burkhanovich",
      entityType: "person",
      jurisdiction: "RU"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "identity_variant_preparation",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v2"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "core_sanctions_screening",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v2"
    });

    const [coverageRows, candidates] = await Promise.all([
      prisma.sourceCoverage.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceDefinitionId: "asc" }
      }),
      prisma.matchCandidate.findMany({
        where: { caseId: setup.caseId },
        orderBy: { sourceListId: "asc" }
      })
    ]);

    expect(
      coverageRows.some(
        (coverage) =>
          coverage.sourceDefinitionId === "ofac-sdn" &&
          coverage.coverageState === "found_result"
      )
    ).toBe(true);
    expect(
      candidates.some(
        (candidate) =>
          candidate.sourceListId === "ofac-sdn" &&
          candidate.sourceEntityId === "Q503147" &&
          candidate.matchState === "possible_hit"
      )
    ).toBe(true);
  });

  it("upgrades the subject on an exact official registry match", async () => {
    process.env.TAVILY_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const query = String(body.query ?? "");

      const results =
        query.includes("official registry") || query.includes("Acme Limited")
          ? [
              {
                title: "Acme Limited - Companies House",
                url: "https://find-and-update.company-information.service.gov.uk/company/12345678",
                content:
                  "Acme Limited company number 12345678 official filing history website https://acme.example"
              }
            ]
          : [];

      return new Response(JSON.stringify({ results }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }));

    const setup = await createCaseWithSubject(prisma, {
      displayName: "Acme Limited",
      entityType: "organization",
      jurisdiction: "GB",
      registrationNumber: "12345678",
      website: "https://acme.example"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "identity_variant_preparation",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "registry_ownership_pass",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    const subject = await prisma.caseSubject.findUnique({
      where: { id: setup.subjectId }
    });
    const leads = await prisma.lead.findMany({
      where: { caseId: setup.caseId }
    });

    expect(subject?.legalName).toBe("Acme Limited");
    expect(leads.some((lead) => lead.status === "verified")).toBe(true);
    expect(
      leads.some((lead) =>
        lead.url.includes("company-information.service.gov.uk/company/12345678")
      )
    ).toBe(true);
  });

  it("writes OSINT leads only and appends failure events when Tavily is unavailable", async () => {
    const setup = await createCaseWithSubject(prisma, {
      displayName: "Acme Limited",
      entityType: "organization",
      jurisdiction: "GB"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "identity_variant_preparation",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "osint_enrichment",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    const unavailableEvent = await prisma.caseEvent.findFirst({
      where: {
        caseId: setup.caseId,
        eventType: "osint_provider_unavailable"
      }
    });
    expect(unavailableEvent).toBeTruthy();

    process.env.TAVILY_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const path = String(_input);

      if (path.includes("/research")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                title: "Acme corruption case expanded analysis",
                url: "https://news.example.com/acme-corruption-analysis",
                content: "Expanded reporting on corruption allegations."
              }
            ]
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      }

      return new Response(
        JSON.stringify({
          results: [
            {
              title: "Acme corruption lawsuit filed",
              url: "https://news.example.com/acme-lawsuit",
              content: `Search query: ${body.query} corruption lawsuit court filing`,
              score: 0.92
            }
          ]
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
    }));

    await executeCasePhase(prisma, {
      id: setup.caseId,
      currentPhase: "osint_enrichment",
      primarySubjectId: setup.subjectId,
      policyVersion: "policy.v1"
    });

    const leads = await prisma.lead.findMany({
      where: { caseId: setup.caseId },
      orderBy: { discoveredAt: "asc" }
    });
    const findings = await prisma.finding.findMany({
      where: { caseId: setup.caseId }
    });

    expect(leads.length).toBeGreaterThan(0);
    expect(leads.every((lead) => ["tavily_search", "tavily_research"].includes(lead.discoveredBy))).toBe(
      true
    );
    expect(findings).toHaveLength(0);
  });
});

async function createCaseWithSubject(
  prisma: Awaited<ReturnType<typeof createTestPrisma>>["prisma"],
  input: {
  displayName: string;
  legalName?: string;
  entityType: "person" | "organization";
  jurisdiction?: string;
  registrationNumber?: string;
  website?: string;
}
) {
  const caseId = randomUUID();
  const subjectId = randomUUID();
  const now = "2026-04-11T00:00:00.000Z";

  await createCase(prisma, {
    id: caseId,
    status: "investigating",
    ownerUserId: "user-analyst-1",
    mode: "enhanced_dd",
    policyVersion: "policy.v1",
    primarySubjectId: subjectId,
    analystOverrideApplied: false,
    currentPhase: "identity_variant_preparation",
    createdAt: now,
    updatedAt: now
  });

  await createCaseSubject(prisma, {
    id: subjectId,
    caseId,
    role: "primary_subject",
    entityType: input.entityType,
    displayName: input.displayName,
    legalName: input.legalName,
    aliases: [],
    jurisdiction: input.jurisdiction,
    registrationNumber: input.registrationNumber,
    website: input.website
  });

  return { caseId, subjectId };
}
