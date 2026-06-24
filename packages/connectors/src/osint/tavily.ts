export type TavilyFetch = typeof fetch;

export type TavilyClientConfig = {
  apiKey: string;
  project?: string;
  baseUrl?: string;
  fetchFn?: TavilyFetch;
  researchPollAttempts?: number;
  researchPollDelayMs?: number;
};

export type TavilySearchDepth = "basic" | "advanced" | "fast" | "ultra-fast";
export type TavilySearchTopic = "general" | "news" | "finance";

export type TavilySearchRequest = {
  query: string;
  search_depth?: TavilySearchDepth;
  topic?: TavilySearchTopic;
  time_range?: "day" | "week" | "month" | "year" | "d" | "w" | "m" | "y";
  max_results?: number;
  chunks_per_source?: 1 | 2 | 3;
  include_answer?: boolean;
  include_images?: boolean;
  include_raw_content?: boolean;
  include_favicon?: boolean;
};

export type TavilySearchResult = {
  title: string;
  url: string;
  content: string;
  score?: number;
  raw_content?: string | null;
  favicon?: string | null;
  images?: Array<{
    url: string;
    description?: string;
  }>;
};

export type TavilySearchResponse = {
  query: string;
  answer?: string;
  images?: string[];
  results: TavilySearchResult[];
  response_time?: string;
  auto_parameters?: Record<string, unknown>;
  usage?: {
    credits?: number;
  };
  request_id?: string;
};

export type TavilyExtractRequest = {
  urls: string[];
  extract_depth?: "basic" | "advanced";
  include_images?: boolean;
};

export type TavilyExtractResponse = {
  results: Array<{
    url: string;
    raw_content?: string | null;
    content?: string;
    images?: Array<{ url: string; description?: string }>;
  }>;
  failed_results?: string[];
  request_id?: string;
};

export type TavilyCrawlRequest = {
  url: string;
  instructions?: string;
  max_depth?: number;
  max_breadth?: number;
  limit?: number;
};

export type TavilyMapRequest = {
  url: string;
  max_depth?: number;
  max_breadth?: number;
  limit?: number;
};

export type TavilyMapResponse = {
  results: Array<{
    url: string;
    title?: string;
  }>;
  request_id?: string;
};

export type TavilyResearchRequest = {
  input: string;
  model?: "mini" | "pro" | "auto";
  stream?: boolean;
  output_schema?: Record<string, unknown>;
};

export type TavilyResearchTaskResponse = {
  request_id?: string;
  created_at?: string;
  status?: string;
  input?: string;
  model?: string;
  response_time?: number | string;
};

export type TavilyResearchStatusResponse = TavilyResearchTaskResponse & {
  content?: string;
  sources?: Array<{
    title: string;
    url: string;
    content?: string;
    raw_content?: string | null;
    favicon?: string | null;
    score?: number;
  }>;
  error?: string;
};

export type TavilyResearchResponse = TavilyResearchStatusResponse & {
  answer?: string;
  results?: TavilySearchResult[];
};

export class TavilyClient {
  private readonly apiKey: string;
  private readonly project?: string;
  private readonly baseUrl: string;
  private readonly fetchFn: TavilyFetch;
  private readonly researchPollAttempts: number;
  private readonly researchPollDelayMs: number;

  constructor(config: TavilyClientConfig) {
    if (!config.apiKey) {
      throw new Error("Tavily API key is required.");
    }

    this.apiKey = config.apiKey;
    this.project = config.project;
    this.baseUrl = config.baseUrl ?? "https://api.tavily.com";
    this.fetchFn = config.fetchFn ?? fetch;
    this.researchPollAttempts = config.researchPollAttempts ?? 30;
    this.researchPollDelayMs = config.researchPollDelayMs ?? 2_000;
  }

  async search(request: TavilySearchRequest): Promise<TavilySearchResponse> {
    return this.request<TavilySearchResponse>("POST", "/search", request);
  }

  async extract(
    request: TavilyExtractRequest | string | string[]
  ): Promise<TavilyExtractResponse> {
    const normalized =
      typeof request === "string"
        ? { urls: [request] }
        : Array.isArray(request)
          ? { urls: request }
          : request;

    return this.request<TavilyExtractResponse>("POST", "/extract", normalized);
  }

  async crawl(request: TavilyCrawlRequest) {
    return this.request<Record<string, unknown>>("POST", "/crawl", request);
  }

  async map(request: TavilyMapRequest | string): Promise<TavilyMapResponse> {
    const normalized = typeof request === "string" ? { url: request } : request;
    return this.request<TavilyMapResponse>("POST", "/map", normalized);
  }

  async research(
    request: TavilyResearchRequest | string
  ): Promise<TavilyResearchResponse> {
    const normalized =
      typeof request === "string" ? { input: request } : request;

    console.info("[tavily] creating research task", {
      input: normalized.input,
      model: normalized.model ?? "auto",
      stream: normalized.stream ?? false
    });

    const created = await this.request<TavilyResearchTaskResponse>(
      "POST",
      "/research",
      normalized
    );

    console.info("[tavily] research task created", {
      requestId: created.request_id,
      status: created.status,
      responseTime: created.response_time
    });

    if (!created.request_id) {
      return normalizeResearchResponse(created);
    }

    return this.pollResearchResult(created.request_id);
  }

  private async request<TResponse>(
    method: "GET" | "POST",
    path: string,
    body?: Record<string, unknown>
  ): Promise<TResponse> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(this.project ? { "X-Project-ID": this.project } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    if (!response.ok) {
      const responseBody = await readErrorBody(response);
      console.error("[tavily] request failed", {
        method,
        path,
        status: response.status,
        statusText: response.statusText,
        requestBody: body,
        responseBody
      });
      throw new Error(
        `Tavily request failed with ${response.status} ${response.statusText} on ${path}${responseBody ? `: ${responseBody}` : ""}`
      );
    }

    return (await response.json()) as TResponse;
  }

  private async pollResearchResult(
    requestId: string,
    options: {
      attempts?: number;
      delayMs?: number;
    } = {}
  ): Promise<TavilyResearchResponse> {
    const attempts = options.attempts ?? this.researchPollAttempts;
    const delayMs = options.delayMs ?? this.researchPollDelayMs;
    let lastObservedStatus: string | undefined;
    let lastResponseTime: string | number | undefined;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const response = await this.request<TavilyResearchStatusResponse>(
        "GET",
        `/research/${requestId}`
      );
      lastObservedStatus = response.status;
      lastResponseTime = response.response_time;

      console.info("[tavily] research status", {
        requestId,
        attempt,
        status: response.status,
        sourceCount: response.sources?.length ?? 0,
        responseTime: response.response_time ?? null
      });

      if (response.status === "completed") {
        return normalizeResearchResponse(response);
      }

      if (response.status === "failed") {
        throw new Error(
          `Tavily research task ${requestId} failed${response.error ? `: ${response.error}` : "."}`
        );
      }

      await sleep(delayMs);
    }

    throw new Error(
      `Tavily research task ${requestId} did not complete after ${attempts} poll attempts (${attempts * delayMs}ms wait budget). Last status: ${lastObservedStatus ?? "unknown"}${lastResponseTime !== undefined ? `, Tavily response_time: ${String(lastResponseTime)}` : ""}.`
    );
  }
}

export function createTavilyClientFromEnv(
  fetchFn?: TavilyFetch,
  env: NodeJS.ProcessEnv = process.env
) {
  const apiKey = env.TAVILY_API_KEY;

  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured.");
  }

  return new TavilyClient({
    apiKey,
    project: env.TAVILY_PROJECT,
    fetchFn,
    researchPollAttempts: parsePositiveInt(env.TAVILY_RESEARCH_POLL_ATTEMPTS),
    researchPollDelayMs: parsePositiveInt(env.TAVILY_RESEARCH_POLL_DELAY_MS)
  });
}

function normalizeResearchResponse(
  response: TavilyResearchTaskResponse | TavilyResearchStatusResponse
): TavilyResearchResponse {
  const statusResponse = response as TavilyResearchStatusResponse;
  const results = (statusResponse.sources ?? []).map((source) => ({
    title: source.title,
    url: source.url,
    content: source.content ?? "",
    raw_content: source.raw_content ?? null,
    favicon: source.favicon ?? null,
    score: source.score
  }));

  return {
    ...statusResponse,
    answer: statusResponse.content,
    results
  };
}

async function readErrorBody(response: Response) {
  try {
    const text = await response.text();
    return text.trim() || undefined;
  } catch {
    return undefined;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parsePositiveInt(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return parsed;
}
