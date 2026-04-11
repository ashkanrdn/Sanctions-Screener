import { describe, expect, it } from "vitest";

import { buildHeuristicLeadDrafts } from "../src";

const ADVERSE_MEDIA_RESULT = {
  url: "https://www.bbc.co.uk/news/fraud-scandal",
  title: "Executive named in money laundering investigation",
  content:
    "A senior executive was indicted on charges of bribery and money laundering in connection with a sanctions violation. Court documents revealed the scheme.",
  score: 0.85
};

const REGISTRY_RESULT = {
  url: "https://find-and-update.company-information.service.gov.uk/company/00445790",
  title: "HSBC Holdings PLC — Companies House",
  content:
    "Company filing overview for HSBC Holdings PLC. Registered in England and Wales. View company officers, filings, and accounts.",
  score: 0.72
};

const UNRELATED_RESULT = {
  url: "https://unrelated.example.com/page",
  title: "Random page",
  content: "Nothing relevant here. Generic content.",
  score: 0.1
};

describe("buildHeuristicLeadDrafts — contract tests", () => {
  it("generates one draft per search result", () => {
    const drafts = buildHeuristicLeadDrafts({
      searchResults: [ADVERSE_MEDIA_RESULT, REGISTRY_RESULT]
    });
    expect(drafts.length).toBe(2);
  });

  it("infers adverse_media for news with negative keywords", () => {
    const drafts = buildHeuristicLeadDrafts({ searchResults: [ADVERSE_MEDIA_RESULT] });
    expect(drafts[0]?.leadType).toBe("adverse_media");
  });

  it("infers official_registry for Companies House URLs", () => {
    const drafts = buildHeuristicLeadDrafts({ searchResults: [REGISTRY_RESULT] });
    expect(drafts[0]?.leadType).toBe("official_registry");
  });

  it("sets a numeric relevanceScore from source score", () => {
    const drafts = buildHeuristicLeadDrafts({ searchResults: [ADVERSE_MEDIA_RESULT] });
    expect(typeof drafts[0]?.relevanceScore).toBe("number");
    expect(drafts[0]!.relevanceScore!).toBeGreaterThan(0);
    expect(drafts[0]!.relevanceScore!).toBeLessThanOrEqual(1);
  });

  it("trims summary to at most 300 characters", () => {
    const drafts = buildHeuristicLeadDrafts({ searchResults: [ADVERSE_MEDIA_RESULT] });
    expect(drafts[0]!.summary!.length).toBeLessThanOrEqual(300);
  });

  it("applies jurisdictionHint to all drafts", () => {
    const drafts = buildHeuristicLeadDrafts({
      searchResults: [ADVERSE_MEDIA_RESULT, REGISTRY_RESULT],
      jurisdiction: "GB"
    });
    expect(drafts.every((d) => d.jurisdictionHint === "GB")).toBe(true);
  });

  it("produces empty array for empty input", () => {
    const drafts = buildHeuristicLeadDrafts({ searchResults: [] });
    expect(drafts).toHaveLength(0);
  });

  it("each draft has required fields: leadType, title, url, sourceDomain", () => {
    const drafts = buildHeuristicLeadDrafts({
      searchResults: [ADVERSE_MEDIA_RESULT, REGISTRY_RESULT, UNRELATED_RESULT]
    });
    for (const draft of drafts) {
      expect(draft.leadType).toBeTruthy();
      expect(draft.title).toBeTruthy();
      expect(draft.url).toBeTruthy();
      expect(draft.sourceDomain).toBeTruthy();
    }
  });
});
