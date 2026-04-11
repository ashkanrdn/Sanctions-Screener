import { describe, expect, it } from "vitest";

import { type TavilySearchResult } from "@aml-dd/connectors";
import type { CaseSubject } from "@aml-dd/contracts";

import {
  buildHeuristicEntityResolution,
  buildHeuristicLeadDrafts,
  buildHeuristicRegistryDiscovery,
  buildHeuristicSearchPlan,
  evaluateExactOfficialSubjectUpgrade,
  searchPlannerInputSchema
} from "../src";

describe("bounded agent outputs", () => {
  it("builds a structured search plan with a 10-year default", () => {
    const plan = buildHeuristicSearchPlan(
      searchPlannerInputSchema.parse({
        subjectName: "Acme Limited",
        entityType: "organization",
        jurisdiction: "GB"
      })
    );

    expect(plan.extraSearchVariants).toContain("Acme");
    expect(plan.negativeNewsQueries.some((query: string) => query.includes("since"))).toBe(
      true
    );
    expect(plan.officialRegistryQueries[0]).toContain("official registry");
  });

  it("resolves an exact official candidate from search results", () => {
    const hypothesis = buildHeuristicEntityResolution({
      subjectName: "Acme Limited",
      legalName: "Acme Limited",
      entityType: "organization",
      jurisdiction: "GB",
      website: "https://acme.example",
      searchResults: [
        mockResult({
          title: "Acme Limited - Companies House",
          url: "https://find-and-update.company-information.service.gov.uk/company/12345678",
          content: "Acme Limited company number 12345678"
        })
      ]
    });

    expect(hypothesis.winningCandidates).toHaveLength(1);
    expect(hypothesis.winningCandidates[0]?.sourceDomain).toContain("service.gov.uk");
  });

  it("finds an official public registry candidate", () => {
    const discovery = buildHeuristicRegistryDiscovery({
      jurisdiction: "GB",
      searchResults: [
        mockResult({
          title: "Acme Limited - Companies House",
          url: "https://find-and-update.company-information.service.gov.uk/company/12345678",
          content: "View company filing history"
        })
      ]
    });

    expect(discovery.officialRegistryUrl).toContain("service.gov.uk");
    expect(discovery.accessMode).toBe("public");
  });

  it("normalizes Tavily results into lead drafts", () => {
    const leads = buildHeuristicLeadDrafts({
      jurisdiction: "GB",
      searchResults: [
        mockResult({
          title: "Acme Limited fraud lawsuit",
          url: "https://news.example.com/acme-lawsuit",
          content: "Fraud lawsuit filed against Acme Limited",
          score: 0.88
        })
      ]
    });

    expect(leads[0]).toMatchObject({
      leadType: "adverse_media",
      discoveredBy: "tavily_search"
    });
  });
});

describe("exact official match gating", () => {
  const subject: CaseSubject = {
    id: "subject-1",
    caseId: "case-1",
    role: "primary_subject",
    entityType: "organization",
    displayName: "Acme Limited",
    legalName: "Acme Limited",
    aliases: [],
    registrationNumber: "12345678",
    website: "https://acme.example"
  };

  it("upgrades on one exact official winning candidate", () => {
    const decision = evaluateExactOfficialSubjectUpgrade({
      subject,
      entityResolution: {
        bestLegalName: "Acme Limited",
        entityType: "organization",
        incorporationJurisdiction: "GB",
        confidence: 0.95,
        supportingSourceUrls: ["https://find-and-update.company-information.service.gov.uk/company/12345678"],
        winningCandidates: [
          {
            legalName: "Acme Limited",
            entityType: "organization",
            incorporationJurisdiction: "GB",
            sourceUrl: "https://find-and-update.company-information.service.gov.uk/company/12345678",
            sourceDomain: "find-and-update.company-information.service.gov.uk",
            confidence: 0.95,
            website: "https://acme.example",
            registrationNumber: "12345678",
            rationale: "Exact official match"
          }
        ],
        additionalCandidates: []
      },
      registryDiscovery: {
        officialRegistryUrl: "https://find-and-update.company-information.service.gov.uk/company/12345678",
        accessMode: "public",
        incorporationJurisdiction: "GB",
        fallbackUrls: [],
        winningCandidates: [
          {
            name: "Companies House",
            registryUrl: "https://find-and-update.company-information.service.gov.uk/company/12345678",
            sourceDomain: "find-and-update.company-information.service.gov.uk",
            accessMode: "public",
            confidence: 0.95,
            official: true,
            rationale: "Official registry"
          }
        ],
        supportingSourceUrls: ["https://find-and-update.company-information.service.gov.uk/company/12345678"]
      }
    });

    expect(decision.shouldUpgrade).toBe(true);
  });

  it("does not upgrade when multiple winning candidates remain", () => {
    const decision = evaluateExactOfficialSubjectUpgrade({
      subject,
      entityResolution: {
        bestLegalName: "Acme Limited",
        entityType: "organization",
        incorporationJurisdiction: "GB",
        confidence: 0.95,
        supportingSourceUrls: [],
        winningCandidates: [
          {
            legalName: "Acme Limited",
            entityType: "organization",
            incorporationJurisdiction: "GB",
            sourceUrl: "https://registry-a.test",
            sourceDomain: "registry-a.test",
            confidence: 0.95,
            website: "https://acme.example",
            registrationNumber: "12345678",
            rationale: "candidate a"
          },
          {
            legalName: "Acme Limited",
            entityType: "organization",
            incorporationJurisdiction: "GB",
            sourceUrl: "https://registry-b.test",
            sourceDomain: "registry-b.test",
            confidence: 0.95,
            website: "https://acme.example",
            registrationNumber: "12345678",
            rationale: "candidate b"
          }
        ],
        additionalCandidates: []
      },
      registryDiscovery: {
        officialRegistryUrl: "https://registry-a.test",
        accessMode: "public",
        incorporationJurisdiction: "GB",
        fallbackUrls: [],
        winningCandidates: [],
        supportingSourceUrls: []
      }
    });

    expect(decision.shouldUpgrade).toBe(false);
  });

  it("does not upgrade on unofficial sources", () => {
    const decision = evaluateExactOfficialSubjectUpgrade({
      subject,
      entityResolution: {
        bestLegalName: "Acme Limited",
        entityType: "organization",
        incorporationJurisdiction: "GB",
        confidence: 0.95,
        supportingSourceUrls: [],
        winningCandidates: [
          {
            legalName: "Acme Limited",
            entityType: "organization",
            incorporationJurisdiction: "GB",
            sourceUrl: "https://blog.example.com/acme",
            sourceDomain: "blog.example.com",
            confidence: 0.95,
            website: "https://acme.example",
            registrationNumber: "12345678",
            rationale: "blog result"
          }
        ],
        additionalCandidates: []
      },
      registryDiscovery: {
        officialRegistryUrl: undefined,
        accessMode: "unknown",
        incorporationJurisdiction: "GB",
        fallbackUrls: [],
        winningCandidates: [
          {
            name: "Acme blog",
            registryUrl: "https://blog.example.com/acme",
            sourceDomain: "blog.example.com",
            accessMode: "unknown",
            confidence: 0.6,
            official: false,
            rationale: "unofficial"
          }
        ],
        supportingSourceUrls: []
      }
    });

    expect(decision.shouldUpgrade).toBe(false);
  });
});

function mockResult(input: {
  title: string;
  url: string;
  content: string;
  score?: number;
}): TavilySearchResult {
  return {
    title: input.title,
    url: input.url,
    content: input.content,
    score: input.score
  };
}
