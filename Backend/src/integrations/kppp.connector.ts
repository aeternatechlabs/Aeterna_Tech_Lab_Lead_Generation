import type { KpppCategory } from "../models/KpppTender";

export const KPPP_ALLOWED_HOST = "kppp.karnataka.gov.in";
export const KPPP_BASE_URL =
  process.env.KPPP_API_BASE_URL?.trim() ||
  "https://kppp.karnataka.gov.in/supplier-registration-service/v1/api";

export const KPPP_CATEGORY_ENDPOINTS: Record<
  KpppCategory,
  { path: string; apiCategory: "WORKS" | "GOODS" | "SERVICES" }
> = {
  Works: {
    path: "portal-service/works/search-eproc-tenders",
    apiCategory: "WORKS",
  },
  Goods: {
    path: "portal-service/search-eproc-tenders",
    apiCategory: "GOODS",
  },
  Services: {
    path: "portal-service/services/search-eproc-tenders",
    apiCategory: "SERVICES",
  },
};

export type KpppSearchStatus = "PUBLISHED" | "CLOSED" | "AWARDED";

export interface KpppRawTender {
  id: number | string;
  tenderNumber?: string;
  title?: string;
  description?: string | null;
  category?: string;
  categoryText?: string;
  ecv?: number | null;
  emdAmount?: number | null;
  tenderFee?: number | null;
  deptId?: number | string | null;
  deptName?: string | null;
  organisationName?: string | null;
  status?: string;
  statusText?: string | null;
  nitId?: number | string | null;
  publishedDate?: string | null;
  submissionStartDate?: string | null;
  tenderClosureDate?: string | null;
  openingDate?: string | null;
  invitingStrategy?: string | null;
  invitingStrategyText?: string | null;
  locationId?: number | string | null;
  locationName?: string | null;
  districtName?: string | null;
  workCategoryName?: string | null;
  tenderType?: string | null;
  contactPerson?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  fileName?: string | null;
  awardInfo?: unknown;
  contractInfo?: unknown;
  [key: string]: unknown;
}

export interface KpppPageResult {
  items: KpppRawTender[];
  totalCount: number;
  page: number;
  size: number;
  hasNext: boolean;
  statusCode: number;
}

export interface KpppConnectivityStatus {
  reachable: boolean;
  authRequired: boolean;
  statusCode: number;
  totalWorksPublished?: number;
  latencyMs: number;
  error?: string;
}

export function assertKpppAllowedUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid KPPP URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS URLs are permitted for KPPP.");
  }
  if (
    parsed.hostname !== KPPP_ALLOWED_HOST &&
    parsed.hostname !== `www.${KPPP_ALLOWED_HOST}`
  ) {
    throw new Error(`Disallowed KPPP host: ${parsed.hostname}`);
  }
  return parsed;
}

export function buildSafeKpppTenderUrl(tenderId: string | number): string {
  const cleanId = encodeURIComponent(String(tenderId).trim());
  const url = `https://${KPPP_ALLOWED_HOST}/#/portal/view-tender/${cleanId}`;
  assertKpppAllowedUrl(url);
  return url;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "AeternaLeadFunnel/1.0",
  };
  const apiKey = process.env.KPPP_API_KEY?.trim();
  if (apiKey) {
    headers["X-API-Key"] = apiKey;
  }
  return headers;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchKpppCategoryPage(params: {
  category: KpppCategory;
  status?: KpppSearchStatus;
  page?: number;
  size?: number;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
}): Promise<KpppPageResult> {
  const categoryCfg = KPPP_CATEGORY_ENDPOINTS[params.category];
  const page = Math.max(0, params.page ?? 0);
  const size = Math.min(100, Math.max(1, params.size ?? 50));
  const status: KpppSearchStatus = params.status ?? "PUBLISHED";
  const timeoutMs = params.timeoutMs ?? 20_000;
  const maxRetries = params.maxRetries ?? 2;
  const fetchFn = params.fetchImpl ?? fetch;

  const base = KPPP_BASE_URL.replace(/\/+$/, "");
  const fullUrl = `${base}/${categoryCfg.path}?page=${page}&size=${size}&order-by-tender-publish=true`;
  assertKpppAllowedUrl(fullUrl);

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetchFn(fullUrl, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          category: categoryCfg.apiCategory,
          status,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `KPPP authentication/authorization failed (HTTP ${res.status}).`,
        );
      }

      if (res.status === 429 || res.status >= 500) {
        const errText = await res.text().catch(() => "");
        throw new Error(
          `KPPP transient HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : ""}`,
        );
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(
          `KPPP HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : ""}`,
        );
      }

      const data = (await res.json()) as unknown;
      if (!Array.isArray(data)) {
        throw new Error("Unexpected KPPP response shape (expected array).");
      }

      const totalHeader = Number(res.headers.get("x-total-count") || 0);
      const linkHeader = res.headers.get("link") || "";
      const hasNext =
        linkHeader.includes('rel="next"') ||
        (totalHeader > 0 && (page + 1) * size < totalHeader);

      return {
        items: data as KpppRawTender[],
        totalCount: Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : data.length,
        page,
        size,
        hasNext,
        statusCode: res.status,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const isAuth =
        lastError.message.includes("HTTP 401") ||
        lastError.message.includes("HTTP 403");
      if (isAuth || attempt >= maxRetries) {
        break;
      }
      const backoffMs = Math.min(4000, 400 * 2 ** attempt);
      await sleep(backoffMs);
    }
  }

  throw lastError || new Error("KPPP request failed.");
}

export async function checkKpppConnectivity(
  fetchImpl?: typeof fetch,
): Promise<KpppConnectivityStatus> {
  const started = Date.now();
  try {
    const res = await fetchKpppCategoryPage({
      category: "Works",
      status: "PUBLISHED",
      page: 0,
      size: 1,
      timeoutMs: 15_000,
      maxRetries: 0,
      fetchImpl,
    });
    return {
      reachable: true,
      authRequired: false,
      statusCode: res.statusCode,
      totalWorksPublished: res.totalCount,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const authRequired = msg.includes("401") || msg.includes("403");
    return {
      reachable: false,
      authRequired,
      statusCode: authRequired ? 401 : 0,
      latencyMs: Date.now() - started,
      error: msg,
    };
  }
}
