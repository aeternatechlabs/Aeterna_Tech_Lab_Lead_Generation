export type SearchProviderName = "exa" | "brave" | "serper" | "tavily";

export type SearchProviderStatus =
  | "ok"
  | "empty"
  | "not_configured"
  | "invalid_key"
  | "quota_exhausted"
  | "rate_limited"
  | "timeout"
  | "error";

export interface SearchOptions {
  maxResults?: number;
  timeoutMs?: number;
}

export interface NormalizedSearchResult {
  provider: SearchProviderName;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  extractedText?: string;
  publishedDate?: string;
  query: string;
  retrievedAt: string;
  requestId?: string;
}

export interface SearchProviderResponse {
  provider: SearchProviderName;
  status: SearchProviderStatus;
  results: NormalizedSearchResult[];
  creditsUsed: number;
  durationMs: number;
  requestId?: string;
  httpStatus?: number;
  error?: string;
}

export interface SearchProvider {
  readonly name: SearchProviderName;
  isConfigured(): boolean;
  search(query: string, options?: SearchOptions): Promise<SearchProviderResponse>;
}

export function extractDomainSafe(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}
