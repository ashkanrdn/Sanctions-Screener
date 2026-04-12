import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/cases/proxy", () => ({
  proxyCaseApi: vi.fn()
}));

describe("final report routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("proxies the final html report API endpoint to the worker", async () => {
    const { proxyCaseApi } = await import("@/server/cases/proxy");
    vi.mocked(proxyCaseApi).mockResolvedValue(
      new Response(
        JSON.stringify({
          caseId: "case-123",
          generatedAt: "2026-04-12T00:00:00.000Z",
          includedInvestigationReport: false,
          html: "<!DOCTYPE html><html><body>Report</body></html>"
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      )
    );

    const { POST } = await import("../src/app/api/cases/[caseId]/final-html-report/route");
    const response = await POST(new Request("http://localhost/api/cases/case-123/final-html-report"), {
      params: Promise.resolve({ caseId: "case-123" })
    });

    expect(proxyCaseApi).toHaveBeenCalledWith("/cases/case-123/final-html-report", {
      method: "POST"
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      caseId: "case-123",
      includedInvestigationReport: false
    });
  });

  it("returns inline html for the browser-facing final report route", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            caseId: "case-123",
            generatedAt: "2026-04-12T00:00:00.000Z",
            includedInvestigationReport: true,
            html: "<!DOCTYPE html><html><body><h1>Report</h1></body></html>"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
    );

    const { GET } = await import("../src/app/cases/[caseId]/final-report/route");
    const response = await GET(new Request("http://localhost/cases/case-123/final-report"), {
      params: Promise.resolve({ caseId: "case-123" })
    });

    expect(fetch).toHaveBeenCalledWith("http://localhost/api/cases/case-123/final-html-report", {
      method: "POST",
      cache: "no-store"
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Content-Disposition")).toBeNull();
    expect(await response.text()).toContain("<!DOCTYPE html>");
  });

  it("returns downloadable html when download mode is requested", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            caseId: "case-123",
            generatedAt: "2026-04-12T00:00:00.000Z",
            includedInvestigationReport: true,
            html: "<!DOCTYPE html><html><body><h1>Report</h1></body></html>"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
    );

    const { GET } = await import("../src/app/cases/[caseId]/final-report/route");
    const response = await GET(
      new Request("http://localhost/cases/case-123/final-report?download=1"),
      {
        params: Promise.resolve({ caseId: "case-123" })
      }
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Content-Disposition")).toBe(
      "attachment; filename=\"case-123-final-report.html\""
    );
  });
});
