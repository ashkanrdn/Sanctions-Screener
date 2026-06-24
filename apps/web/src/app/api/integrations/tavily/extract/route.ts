import { NextResponse } from "next/server";
import { createTavilyClientFromEnv } from "@aml-dd/connectors";

import { mergeByoCredentialEnv } from "@/server/byo-credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json();
  const env = mergeByoCredentialEnv(request.headers);

  if (!env.TAVILY_API_KEY) {
    return NextResponse.json(
      { error: "TAVILY_API_KEY is not configured." },
      { status: 503 }
    );
  }

  try {
    const client = createTavilyClientFromEnv(undefined, env);
    return NextResponse.json(await client.extract(body as never));
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Tavily extract failed."
      },
      { status: 502 }
    );
  }
}
