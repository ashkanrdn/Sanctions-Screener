import { describe, expect, it, vi } from "vitest";

import { createSerializedWorkflowTickRunner } from "../src/jobs/case-runner";

describe("createSerializedWorkflowTickRunner", () => {
  it("coalesces overlapping calls into a single in-flight workflow tick", async () => {
    let release: (() => void) | undefined;
    const runTick = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          })
      )
      .mockResolvedValueOnce();

    const runSerializedTick = createSerializedWorkflowTickRunner(runTick);

    const first = runSerializedTick();
    const second = runSerializedTick();

    expect(first).toBe(second);
    await Promise.resolve();
    expect(runTick).toHaveBeenCalledTimes(1);

    release?.();
    await Promise.all([first, second]);

    await runSerializedTick();
    expect(runTick).toHaveBeenCalledTimes(2);
  });
});
