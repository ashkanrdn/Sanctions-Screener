import { describe, expect, it } from "vitest";

import { getAgentRuntimeConfig, getReasoningModelId } from "../src/runtime";

describe("agent runtime defaults", () => {
  it("defaults the fast lane to gemini-3-flash-preview", () => {
    expect(getAgentRuntimeConfig({}).modelId).toBe("gemini-3-flash-preview");
  });

  it("defaults the reasoning lane to gemini-3.1-pro-preview", () => {
    expect(getReasoningModelId({})).toBe("gemini-3.1-pro-preview");
  });
});
