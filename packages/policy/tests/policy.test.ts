import { describe, expect, it } from "vitest";

import {
  evaluateAvailableDataRisk,
  getPolicyConfig,
  resolveActiveSources,
  resolveScreeningScope
} from "../src";

describe("available-data policy", () => {
  it("resolves the original v1 active and dormant scope from config", () => {
    const policy = getPolicyConfig("policy.v1");
    const scope = resolveScreeningScope(policy);
    const activeSources = resolveActiveSources(scope);

    expect(scope.scopeLabel).toContain("OFAC");
    expect(activeSources.map((source) => source.id)).toEqual([
      "ofac-sdn",
      "ofac-cons"
    ]);
    expect(scope.dormantSourceIds).toContain("us-trade-csl");
  });

  it("keeps broader datasets dormant while producing v1 risk", () => {
    const scope = getPolicyConfig("policy.v1");

    expect(
      evaluateAvailableDataRisk({
        policyConfig: scope,
        candidates: [
          {
            sourceListId: "ofac-cons",
            matchState: "possible_hit"
          }
        ],
        coverageRows: [
          {
            sourceDefinitionId: "ofac-sdn",
            coverageState: "searched_no_result"
          },
          {
            sourceDefinitionId: "ofac-cons",
            coverageState: "found_result"
          }
        ]
      })
    ).toMatchObject({
      rating: "high",
      ruleId: "available-data-policy.high"
    });
  });
});
