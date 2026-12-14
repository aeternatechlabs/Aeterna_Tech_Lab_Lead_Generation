export const TENDERB_SEARCH_URL =
  "https://mcp.tenderstack.io/api/search_tenders";

export interface TenderbRawItem {
  source?: string;
  source_id?: string;
  country?: string;
  buyer?: string;
  title?: string;
  description?: string;
  summary?: string;
  notice_type?: string;
  nature?: string;
  cpv?: string;
  value_amount?: string | number;
  value_currency?: string;
  posted_date?: string;
  deadline?: string;
  url?: string;
  [key: string]: unknown;
}

export interface NormalizedTenderbTender {
  sourceId: string;
  source?: string;
  country?: string;
  buyer?: string;
  title: string;
  description?: string;
  summary?: string;
  noticeType: string;
  nature?: string;
  cpv?: string;
  valueAmount?: string;
  valueCurrency?: string;
  postedDate?: Date;
  deadline?: Date;
  sourceUrl?: string;
  leadScore: number;
  rawPayload: TenderbRawItem;
}

function parseOptionalDate(raw?: string | null): Date | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function computeTenderbScore(params: {
  noticeType?: string;
  deadline?: Date;
  buyer?: string;
  valueAmount?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
}): number {
  let score = 0;
  if ((params.noticeType || "").toUpperCase() === "ACTIVE") score += 25;
  if (params.deadline && params.deadline.getTime() > Date.now()) score += 15;
  if (params.buyer) score += 10;
  if (params.valueAmount) score += 10;
  if (params.website) score += 15;
  if (params.contactEmail) score += 15;
  if (params.contactPhone) score += 10;
  return Math.min(100, Math.max(0, score));
}

export function normalizeTenderbItem(
  raw: TenderbRawItem,
): NormalizedTenderbTender | null {
  const sourceId = String(raw.source_id || "").trim();
  const title = String(raw.title || "").trim();
  if (!sourceId || !title) return null;

  const deadline = parseOptionalDate(raw.deadline);
  const postedDate = parseOptionalDate(raw.posted_date);
  const noticeType = String(raw.notice_type || "ACTIVE").trim().toUpperCase();
  const valueAmount =
    raw.value_amount !== undefined &&
    raw.value_amount !== null &&
    String(raw.value_amount).trim() !== ""
      ? String(raw.value_amount).trim()
      : undefined;

  return {
    sourceId,
    source: raw.source?.trim() || undefined,
    country: raw.country?.trim() || undefined,
    buyer: raw.buyer?.trim() || undefined,
    title,
    description: raw.description?.trim() || undefined,
    summary: raw.summary?.trim() || undefined,
    noticeType,
    nature: raw.nature?.trim() || undefined,
    cpv: raw.cpv?.trim() || undefined,
    valueAmount,
    valueCurrency: raw.value_currency?.trim() || undefined,
    postedDate,
    deadline,
    sourceUrl: raw.url?.trim() || undefined,
    leadScore: computeTenderbScore({
      noticeType,
      deadline,
      buyer: raw.buyer?.trim() || undefined,
      valueAmount,
    }),
    rawPayload: raw,
  };
}

export async function fetchTenderbPage(params: {
  limit?: number;
  offset?: number;
  keyword?: string;
  country?: string;
  openOnly?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  tenders: TenderbRawItem[];
  totalRecords: number;
  httpStatus: number;
}> {
  const apiKey = process.env.TENDERB_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("TENDERB_API_KEY is missing in Backend/.env.");
  }

  const payload: Record<string, unknown> = {
    limit: Math.min(100, Math.max(1, params.limit ?? 50)),
    openOnly: params.openOnly ?? true,
  };
  if (params.offset && params.offset > 0) {
    payload.offset = params.offset;
  }
  if (params.keyword?.trim()) {
    payload.keyword = params.keyword.trim();
  }
  if (params.country?.trim()) {
    payload.country = params.country.trim().toUpperCase();
  }

  const fetcher = params.fetchImpl ?? fetch;
  const response = await fetcher(TENDERB_SEARCH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(params.timeoutMs ?? 25_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `TenderB API authentication failed (HTTP ${response.status}). Check TENDERB_API_KEY.`,
    );
  }
  if (response.status === 429) {
    throw new Error("TenderB API rate limit reached (HTTP 429).");
  }
  if (!response.ok) {
    throw new Error(`TenderB API request failed with HTTP ${response.status}.`);
  }

  const body = (await response.json()) as {
    result?: {
      tenders?: TenderbRawItem[];
      totalRecords?: number;
    };
    tenders?: TenderbRawItem[];
    totalRecords?: number;
  };
  const data = body.result || body;
  const tenders = Array.isArray(data.tenders) ? data.tenders : [];
  return {
    tenders,
    totalRecords:
      typeof data.totalRecords === "number"
        ? data.totalRecords
        : tenders.length,
    httpStatus: response.status,
  };
}
