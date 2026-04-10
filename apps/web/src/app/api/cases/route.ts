import { NextResponse } from "next/server";

import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const response = await proxyCaseApi("/cases");
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}

export async function POST(request: Request) {
  const body = await request.json();
  const response = await proxyCaseApi("/cases", {
    method: "POST",
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
