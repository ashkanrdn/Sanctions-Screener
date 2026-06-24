import { NextResponse } from "next/server";

import { mergeByoCredentialEnv } from "@/server/byo-credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const env = mergeByoCredentialEnv(request.headers);

  return NextResponse.json({
    tavilyConfigured: Boolean(env.TAVILY_API_KEY),
    redisMemoryConfigured: Boolean(env.REDIS_MEMORY_BASE_URL),
    geminiConfigured: Boolean(
      env.GEMINI_API_KEY?.trim() || env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
    )
  });
}
