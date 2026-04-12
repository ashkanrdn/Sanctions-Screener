import { describe, expect, it } from "vitest";

import {
  buildScreeningProfileSummary,
  buildWorkflowHeader,
  computeNextWorkflowTransition
} from "../src";

describe("workflow transitions", () => {
  it("moves queued cases into the first automated phase", () => {
    expect(
      computeNextWorkflowTransition({
        status: "queued",
        currentPhase: null
      })
    ).toMatchObject({
      nextStatus: "investigating",
      nextPhase: "identity_variant_preparation"
    });
  });

  it("moves risk evaluation into deep investigation", () => {
    expect(
      computeNextWorkflowTransition({
        status: "investigating",
        currentPhase: "risk_rule_evaluation"
      })
    ).toMatchObject({
      nextStatus: "investigating",
      nextPhase: "deep_investigation"
    });
  });

  it("moves the final automated phase to analyst review", () => {
    expect(
      computeNextWorkflowTransition({
        status: "investigating",
        currentPhase: "deep_investigation"
      })
    ).toMatchObject({
      nextStatus: "awaiting_analyst",
      nextPhase: "analyst_review"
    });
  });
});

describe("workflow review helpers", () => {
  it("builds a screening profile summary", () => {
    const summary = buildScreeningProfileSummary({
      policyVersion: "policy.v1",
      policyConfig: {
        supportedJurisdictions: ["GB", "US"]
      }
    });

    expect(summary.supportedJurisdictions).toEqual(["GB", "US"]);
    expect(summary.activeSources.map((source) => source.id)).toEqual([
      "ofac-sdn",
      "ofac-cons",
      "us-bis-denied"
    ]);
    expect(summary.dormantSources.map((source) => source.id)).toContain("us-trade-csl");
    expect(summary.categories).toContain("Sanctions");
  });

  it("builds a visible header model", () => {
    const header = buildWorkflowHeader({
      status: "awaiting_analyst",
      currentPhase: "analyst_review",
      riskRating: "medium"
    });

    expect(header.stageLabel).toBe("Analyst Review");
    expect(header.riskLabel).toBe("medium");
  });
});
