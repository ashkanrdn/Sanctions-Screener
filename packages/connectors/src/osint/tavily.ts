export type TavilyFetch = typeof fetch;

export type TavilyClientConfig = {
  apiKey: string;
  project?: string;
  baseUrl?: string;
  fetchFn?: TavilyFetch;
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
  query: string;
  topic?: TavilySearchTopic;
  max_results?: number;
  include_answer?: boolean;
};

export type TavilyResearchResponse = {
  answer?: string;
  results?: TavilySearchResult[];
  request_id?: string;
};

export class TavilyClient {
  private readonly apiKey: string;
  private readonly project?: string;
  private readonly baseUrl: string;
  private readonly fetchFn: TavilyFetch;

  constructor(config: TavilyClientConfig) {
    if (!config.apiKey) {
      throw new Error("Tavily API key is required.");
    }

    this.apiKey = config.apiKey;
    this.project = config.project;
    this.baseUrl = config.baseUrl ?? "https://api.tavily.com";
    this.fetchFn = config.fetchFn ?? fetch;
  }

  async search(request: TavilySearchRequest): Promise<TavilySearchResponse> {
    return this.request<TavilySearchResponse>("/search", request);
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

    return this.request<TavilyExtractResponse>("/extract", normalized);
  }

  async crawl(request: TavilyCrawlRequest) {
    return this.request<Record<string, unknown>>("/crawl", request);
  }

  async map(request: TavilyMapRequest | string): Promise<TavilyMapResponse> {
    const normalized = typeof request === "string" ? { url: request } : request;
    return this.request<TavilyMapResponse>("/map", normalized);
  }

  async research(
    request: TavilyResearchRequest | string
  ): Promise<TavilyResearchResponse> {
    const normalized =
      typeof request === "string" ? { query: request } : request;

    return this.request<TavilyResearchResponse>("/research", normalized);
  }

  private async request<TResponse>(
    path: string,
    body: Record<string, unknown>
  ): Promise<TResponse> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(this.project ? { "X-Project": this.project } : {})
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(
        `Tavily request failed with ${response.status} ${response.statusText}`
      );
    }

    return (await response.json()) as TResponse;
  }
}

export function createTavilyClientFromEnv(fetchFn?: TavilyFetch) {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured.");
  }

  return new TavilyClient({
    apiKey,
    project: process.env.TAVILY_PROJECT,
    fetchFn
  });
}
