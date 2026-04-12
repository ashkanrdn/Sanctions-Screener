import { describe, expect, it, vi } from "vitest";

import {
  getFinalHtmlReportApiPath,
  getFinalReportPath,
  isFinalReportReady,
  openFinalReportWindow
} from "../src/lib/final-report";

describe("final report helpers", () => {
  it("treats ready_for_final_review and finalized as report-ready states", () => {
    expect(isFinalReportReady("ready_for_final_review")).toBe(true);
    expect(isFinalReportReady("finalized")).toBe(true);
    expect(isFinalReportReady("investigating")).toBe(false);
  });

  it("builds view and download paths for the browser-facing report route", () => {
    expect(getFinalReportPath("case-123")).toBe("/cases/case-123/final-report");
    expect(getFinalReportPath("case-123", { download: true })).toBe(
      "/cases/case-123/final-report?download=1"
    );
    expect(getFinalHtmlReportApiPath("case-123")).toBe("/api/cases/case-123/final-html-report");
  });

  it("opens the browser-facing report in a new tab", () => {
    const open = vi.fn();

    openFinalReportWindow({ open }, "case-123");

    expect(open).toHaveBeenCalledWith(
      "/cases/case-123/final-report",
      "_blank",
      "noopener,noreferrer"
    );
  });
});
