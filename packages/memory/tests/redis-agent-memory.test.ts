import { describe, expect, it, vi } from "vitest";

import {
  RedisAgentMemoryClient,
  createRedisAgentMemoryClientFromEnv
} from "../src/redis-agent-memory";

describe("RedisAgentMemoryClient", () => {
  it("calls the health endpoint", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "ok"
      })
    });

    const client = new RedisAgentMemoryClient({
      baseUrl: "http://localhost:8000",
      fetchFn
    });

    const result = await client.health();

    expect(result.status).toBe("ok");
    expect(fetchFn).toHaveBeenCalledWith(
      "http://localhost:8000/v1/health",
      expect.objectContaining({ method: "GET" })
    );
  });

  it("posts long-term memory searches", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        memories: []
      })
    });

    const client = new RedisAgentMemoryClient({
      baseUrl: "http://localhost:8000",
      fetchFn
    });

    await client.searchLongTermMemory({
      text: "when does the analyst prefer to review sanctions hits"
    });

    expect(fetchFn).toHaveBeenCalledWith(
      "http://localhost:8000/v1/long-term-memory/search",
      expect.objectContaining({
        method: "POST"
      })
    );
  });

  it("creates a client from env", () => {
    process.env.REDIS_MEMORY_BASE_URL = "http://localhost:8000";

    const client = createRedisAgentMemoryClientFromEnv();

    expect(client).toBeInstanceOf(RedisAgentMemoryClient);
  });
});
