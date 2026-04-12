import { getFinalHtmlReportApiPath } from "../../../../lib/final-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const upstreamUrl = new URL(getFinalHtmlReportApiPath(caseId), request.url);
  const upstreamResponse = await fetch(upstreamUrl.toString(), {
    method: "POST",
    cache: "no-store"
  });
  const payload = (await upstreamResponse.json()) as {
    html?: string;
    error?: string;
  };

  if (!upstreamResponse.ok || !payload.html) {
    return new Response(payload.error ?? "Unable to generate final report.", {
      status: upstreamResponse.status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8"
      }
    });
  }

  const url = new URL(request.url);
  const isDownload = url.searchParams.get("download") === "1";

  return new Response(payload.html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...(isDownload
        ? {
            "Content-Disposition": `attachment; filename="${caseId}-final-report.html"`
          }
        : {})
    }
  });
}
