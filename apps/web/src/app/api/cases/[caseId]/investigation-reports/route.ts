import { NextResponse } from "next/server";

import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const response = await proxyCaseApi(`/cases/${caseId}/investigation-reports`, {
    method: "POST"
  });
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await context.params;
  const response = await proxyCaseApi(`/cases/${caseId}/investigation-reports/latest`);
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
