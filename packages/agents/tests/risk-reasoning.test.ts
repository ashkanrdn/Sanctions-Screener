import { describe, expect, it } from "vitest";

import { reasonAboutRisk } from "../src/risk-reasoning";

const heuristicEnv = {
  AML_DD_AGENT_MODE: "heuristic"
} as NodeJS.ProcessEnv;

describe("risk reasoning fallback", () => {
  it("escalates a high-risk opaque entity even without sanctions candidates", async () => {
    const result = await reasonAboutRisk({
      subjectName: "Millhouse LLC",
      entityType: "organization",
      jurisdiction: "RU",
      candidates: [],
      findings: [],
      leads: [],
      sourceCoverage: [
        {
          sourceDefinitionId: "ofac-sdn",
          coverageState: "searched_no_result",
          requiredByPolicy: true
        }
      ],
      ownershipEdgeCount: 0,
      env: heuristicEnv
    });

    expect(result.rating).toBe("high");
    expect(result.blockingFactors).toContain("high_risk_jurisdiction:RU");
    expect(result.blockingFactors).toContain("ownership_opaque");
  });

  it("keeps a clean non-high-risk case low even when OSINT leads exist", async () => {
    const result = await reasonAboutRisk({
      subjectName: "Grupo Bimbo S.A.B. de C.V.",
      entityType: "organization",
      jurisdiction: "MX",
      candidates: [],
      findings: [],
      leads: [
        {
          leadType: "adverse_media",
          status: "new",
          title: "Routine litigation coverage"
        }
      ],
      sourceCoverage: [
        {
          sourceDefinitionId: "ofac-sdn",
          coverageState: "searched_no_result",
          requiredByPolicy: true
        }
      ],
      ownershipEdgeCount: 1,
      env: heuristicEnv
    });

    expect(result.rating).toBe("low");
  });

  it("treats confirmed sanctions hits as critical in fallback mode", async () => {
    const result = await reasonAboutRisk({
      subjectName: "Igor Sechin",
      entityType: "person",
      jurisdiction: "RU",
      candidates: [
        {
          sourceListId: "ofac-sdn",
          matchState: "confirmed_hit",
          reasoningLevel: "strong_biographical_corroboration",
          assessmentSummary: "Confirmed by date of birth."
        }
      ],
      findings: [],
      leads: [],
      sourceCoverage: [
        {
          sourceDefinitionId: "ofac-sdn",
          coverageState: "found_result",
          requiredByPolicy: true
        }
      ],
      ownershipEdgeCount: 0,
      env: heuristicEnv
    });

    expect(result.rating).toBe("critical");
    expect(result.recommendedAction).toBe("Escalate immediately for sanctions disposition.");
  });
});
