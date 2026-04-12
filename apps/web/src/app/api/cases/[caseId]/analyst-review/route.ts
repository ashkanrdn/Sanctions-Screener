import { NextResponse } from "next/server";

import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const body = await request.json();
  const response = await proxyCaseApi(`/cases/${caseId}/analyst-review`, {
    method: "POST",
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
