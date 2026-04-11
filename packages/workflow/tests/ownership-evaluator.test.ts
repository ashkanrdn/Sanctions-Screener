import { describe, expect, it } from "vitest";

import { evaluateOwnershipRisk } from "../src/ownership-evaluator";

describe("evaluateOwnershipRisk — 50% threshold", () => {
  it("ownership >= 50% with sanctions hit blocks low", () => {
    const result = evaluateOwnershipRisk([
      {
        subjectId: "sub-1",
        naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
        sanctionsHit: true
      }
    ]);
    expect(result.blocksLow).toBe(true);
    expect(result.rationale).toMatch(/sub-1/);
  });

  it("significant-influence with sanctions hit blocks low", () => {
    const result = evaluateOwnershipRisk([
      {
        subjectId: "sub-2",
        naturesOfControl: ["significant-influence-or-control"],
        sanctionsHit: true
      }
    ]);
    expect(result.blocksLow).toBe(true);
  });

  it("ownership >= 50% without sanctions hit does not block", () => {
    const result = evaluateOwnershipRisk([
      {
        subjectId: "sub-3",
        naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
        sanctionsHit: false
      }
    ]);
    expect(result.blocksLow).toBe(false);
  });

  it("director role with sanctions hit but no ownership control does not block", () => {
    // Directors are not owners — absence of naturesOfControl means no ownership block
    const result = evaluateOwnershipRisk([
      {
        subjectId: "sub-4",
        naturesOfControl: [],
        sanctionsHit: true
      }
    ]);
    expect(result.blocksLow).toBe(false);
  });

  it("empty linked parties does not block", () => {
    const result = evaluateOwnershipRisk([]);
    expect(result.blocksLow).toBe(false);
  });

  it("only the controlling party triggers block — other party without control is ignored", () => {
    const result = evaluateOwnershipRisk([
      {
        subjectId: "sub-5",
        naturesOfControl: ["ownership-of-shares-25-to-50-percent"],
        sanctionsHit: true
      },
      {
        subjectId: "sub-6",
        naturesOfControl: ["ownership-of-shares-50-to-75-percent"],
        sanctionsHit: true
      }
    ]);
    expect(result.blocksLow).toBe(true);
    expect(result.rationale).toMatch(/sub-6/);
  });
});
