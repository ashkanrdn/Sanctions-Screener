import { NextResponse } from "next/server";

import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string; findingId: string }> }
) {
  const { caseId, findingId } = await context.params;
  const body = await request.json();
  const response = await proxyCaseApi(
    `/cases/${caseId}/findings/${findingId}/disposition`,
    {
      method: "POST",
      body: JSON.stringify(body)
    }
  );
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
