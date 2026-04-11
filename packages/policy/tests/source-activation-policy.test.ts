import { describe, expect, it } from "vitest";

import {
  evaluateAvailableDataRisk,
  getPolicyConfig,
  resolveActiveSources,
  resolveScreeningScope
} from "../src";

describe("source activation policy", () => {
  it("uses the activated v2 policy as the default scope", () => {
    const scope = resolveScreeningScope(getPolicyConfig());
    const activeSources = resolveActiveSources(scope);

    expect(scope.version).toBe("policy.v2");
    expect(activeSources.map((source) => source.id)).toEqual([
      "ofac-sdn",
      "ofac-cons",
      "us-bis-denied"
    ]);
    expect(scope.dormantSourceIds).toContain("us-trade-csl");
  });

  it("preserves OFAC semantics under the activated policy", () => {
    const scope = getPolicyConfig("policy.v2");

    expect(
      evaluateAvailableDataRisk({
        policyConfig: scope,
        candidates: [
          {
            sourceListId: "ofac-sdn",
            matchState: "confirmed_hit"
          }
        ],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "found_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" }
        ]
      })
    ).toMatchObject({
      rating: "critical",
      ruleId: "available-data-policy.critical"
    });

    expect(
      evaluateAvailableDataRisk({
        policyConfig: scope,
        candidates: [
          {
            sourceListId: "ofac-cons",
            matchState: "confirmed_hit"
          }
        ],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "found_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" }
        ]
      })
    ).toMatchObject({
      rating: "high",
      ruleId: "available-data-policy.high"
    });
  });

  it("treats the activated BIS source as non-low on confirmed hits and incomplete on coverage gaps", () => {
    const scope = getPolicyConfig("policy.v2");

    expect(
      evaluateAvailableDataRisk({
        policyConfig: scope,
        candidates: [
          {
            sourceListId: "us-bis-denied",
            matchState: "confirmed_hit"
          }
        ],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "found_result" }
        ]
      })
    ).toMatchObject({
      rating: "high",
      ruleId: "available-data-policy.high"
    });

    expect(
      evaluateAvailableDataRisk({
        policyConfig: scope,
        candidates: [],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "error" }
        ]
      })
    ).toMatchObject({
      rating: "incomplete",
      ruleId: "available-data-policy.incomplete"
    });
  });
});

describe("policy.v3 — OFAC SDN + CONS + BIS + CSL", () => {
  it("resolves v3 active sources including us-trade-csl", () => {
    const v3 = getPolicyConfig("policy.v3");
    const sources = resolveActiveSources(v3);
    expect(sources.map((s) => s.id)).toEqual([
      "ofac-sdn",
      "ofac-cons",
      "us-bis-denied",
      "us-trade-csl"
    ]);
  });

  it("CSL confirmed hit resolves to high", () => {
    const v3 = getPolicyConfig("policy.v3");
    expect(
      evaluateAvailableDataRisk({
        policyConfig: v3,
        candidates: [{ sourceListId: "us-trade-csl", matchState: "confirmed_hit" }],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-trade-csl", coverageState: "found_result" }
        ]
      })
    ).toMatchObject({ rating: "high" });
  });

  it("OFAC SDN confirmed hit still critical under v3", () => {
    const v3 = getPolicyConfig("policy.v3");
    expect(
      evaluateAvailableDataRisk({
        policyConfig: v3,
        candidates: [{ sourceListId: "ofac-sdn", matchState: "confirmed_hit" }],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "found_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-trade-csl", coverageState: "searched_no_result" }
        ]
      })
    ).toMatchObject({ rating: "critical" });
  });

  it("no-hit across all v3 sources yields low with complete 4-source coverage", () => {
    const v3 = getPolicyConfig("policy.v3");
    expect(
      evaluateAvailableDataRisk({
        policyConfig: v3,
        candidates: [],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-trade-csl", coverageState: "searched_no_result" }
        ]
      })
    ).toMatchObject({ rating: "low" });
  });

  it("missing CSL coverage yields incomplete", () => {
    const v3 = getPolicyConfig("policy.v3");
    expect(
      evaluateAvailableDataRisk({
        policyConfig: v3,
        candidates: [],
        coverageRows: [
          { sourceDefinitionId: "ofac-sdn", coverageState: "searched_no_result" },
          { sourceDefinitionId: "ofac-cons", coverageState: "searched_no_result" },
          { sourceDefinitionId: "us-bis-denied", coverageState: "searched_no_result" }
          // us-trade-csl intentionally missing
        ]
      })
    ).toMatchObject({ rating: "incomplete" });
  });
});
