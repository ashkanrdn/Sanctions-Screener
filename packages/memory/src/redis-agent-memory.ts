export type MemoryFetch = typeof fetch;

export type AgentMemoryClientConfig = {
  baseUrl: string;
  bearerToken?: string;
  fetchFn?: MemoryFetch;
};

export type MemoryRecordInput = {
  text: string;
  memory_type: "semantic" | "episodic";
  topics?: string[];
  user_id?: string;
  session_id?: string;
  metadata?: Record<string, unknown>;
};

export type LongTermSearchRequest = {
  text: string;
  user_id?: string;
  session_id?: string;
  limit?: number;
  filters?: Record<string, unknown>;
};

export type AgentMemoryHealth = {
  status?: string;
  timestamp?: string;
};

export class RedisAgentMemoryClient {
  private readonly baseUrl: string;
  private readonly bearerToken?: string;
  private readonly fetchFn: MemoryFetch;

  constructor(config: AgentMemoryClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.bearerToken = config.bearerToken;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  async health(): Promise<AgentMemoryHealth> {
    return this.request<AgentMemoryHealth>("/v1/health", {
      method: "GET"
    });
  }

  async getWorkingMemory(sessionId: string) {
    return this.request<Record<string, unknown>>(
      `/v1/working-memory/${encodeURIComponent(sessionId)}`,
      {
        method: "GET"
      }
    );
  }

  async updateWorkingMemory(
    sessionId: string,
    payload: Record<string, unknown>
  ) {
    return this.request<Record<string, unknown>>(
      `/v1/working-memory/${encodeURIComponent(sessionId)}`,
      {
        method: "PUT",
        body: payload
      }
    );
  }

  async createLongTermMemory(records: MemoryRecordInput[]) {
    return this.request<Record<string, unknown>>("/v1/long-term-memory", {
      method: "POST",
      body: records
    });
  }

  async searchLongTermMemory(request: LongTermSearchRequest) {
    return this.request<Record<string, unknown>>("/v1/long-term-memory/search", {
      method: "POST",
      body: request
    });
  }

  async memoryPrompt(payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>("/v1/memory-prompt", {
      method: "POST",
      body: payload
    });
  }

  private async request<TResponse>(
    path: string,
    init: {
      method: "GET" | "POST" | "PUT";
      body?: unknown;
    }
  ): Promise<TResponse> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: init.method,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(this.bearerToken
          ? { Authorization: `Bearer ${this.bearerToken}` }
          : {})
      },
      body: init.body ? JSON.stringify(init.body) : undefined
    });

    if (!response.ok) {
      throw new Error(
        `Redis Agent Memory request failed with ${response.status} ${response.statusText}`
      );
    }

    return (await response.json()) as TResponse;
  }
}

export function createRedisAgentMemoryClientFromEnv(fetchFn?: MemoryFetch) {
  const baseUrl = process.env.REDIS_MEMORY_BASE_URL;

  if (!baseUrl) {
    throw new Error("REDIS_MEMORY_BASE_URL is not configured.");
  }

  return new RedisAgentMemoryClient({
    baseUrl,
    bearerToken: process.env.REDIS_MEMORY_BEARER_TOKEN,
    fetchFn
  });
}
