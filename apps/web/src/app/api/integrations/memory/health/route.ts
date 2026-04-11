import { NextResponse } from "next/server";

import { proxyCaseApi } from "@/server/cases/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const response = await proxyCaseApi("/integrations/memory/health");
  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
