export const COLORADO_SOS_API_URL =
  "https://data.colorado.gov/resource/4ykn-tg5h.json";

export interface ColoradoSosRawEntity {
  entityid?: string;
  entityname?: string;
  principaladdress1?: string;
  principaladdress2?: string;
  principalcity?: string;
  principalstate?: string;
  principalzipcode?: string;
  principalcountry?: string;
  entitystatus?: string;
  entitytype?: string;
  agentfirstname?: string;
  agentmiddlename?: string;
  agentlastname?: string;
  entityformdate?: string;
  [key: string]: unknown;
}

export interface NormalizedColoradoSosEntity {
  entityId: string;
  entityName: string;
  entityStatus: string;
  entityType?: string;
  entityFormDate?: Date;
  principalAddress?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  agentName?: string;
  sourceUrl: string;
  leadScore: number;
  rawPayload: ColoradoSosRawEntity;
}

export function computeColoradoSosScore(params: {
  entityStatus?: string;
  principalAddress?: string;
  agentName?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
}): number {
  let score = 0;
  if ((params.entityStatus || "").toLowerCase().includes("good standing")) score += 25;
  if (params.principalAddress) score += 10;
  if (params.agentName) score += 15;
  if (params.website) score += 20;
  if (params.contactEmail) score += 20;
  if (params.contactPhone) score += 10;
  return Math.min(100, Math.max(0, score));
}

export function normalizeColoradoSosEntity(
  raw: ColoradoSosRawEntity,
): NormalizedColoradoSosEntity | null {
  const entityId = String(raw.entityid || "").trim();
  const entityName = String(raw.entityname || "").trim();
  if (!entityId || !entityName) return null;

  const addressParts = [
    raw.principaladdress1,
    raw.principaladdress2,
    raw.principalcity,
    raw.principalstate,
    raw.principalzipcode,
    raw.principalcountry,
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  const principalAddress =
    addressParts.length > 0 ? addressParts.join(", ") : undefined;

  const agentParts = [
    raw.agentfirstname,
    raw.agentmiddlename,
    raw.agentlastname,
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  const agentName = agentParts.length > 0 ? agentParts.join(" ") : undefined;

  let entityFormDate: Date | undefined;
  if (raw.entityformdate) {
    const d = new Date(raw.entityformdate);
    if (!Number.isNaN(d.getTime())) {
      entityFormDate = d;
    }
  }

  const entityStatus = String(raw.entitystatus || "Good Standing").trim();

  return {
    entityId,
    entityName,
    entityStatus,
    entityType: raw.entitytype?.trim() || undefined,
    entityFormDate,
    principalAddress,
    city: raw.principalcity?.trim() || undefined,
    state: raw.principalstate?.trim() || undefined,
    zipCode: raw.principalzipcode?.trim() || undefined,
    country: raw.principalcountry?.trim() || undefined,
    agentName,
    sourceUrl: `https://www.sos.state.co.us/biz/BusinessEntityDetail.do?quitButtonDestination=BusinessEntityResults&nameTyp=ENT&masterFileId=${encodeURIComponent(entityId)}`,
    leadScore: computeColoradoSosScore({
      entityStatus,
      principalAddress,
      agentName,
    }),
    rawPayload: raw,
  };
}

export async function fetchColoradoSosPage(params: {
  limit?: number;
  offset?: number;
  q?: string;
  city?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  entities: ColoradoSosRawEntity[];
  httpStatus: number;
}> {
  const token = process.env.COLORADO_SOS_APP_TOKEN?.trim();
  if (!token) {
    throw new Error("COLORADO_SOS_APP_TOKEN is missing in Backend/.env.");
  }

  const url = new URL(COLORADO_SOS_API_URL);
  const limit = Math.min(200, Math.max(1, params.limit ?? 50));
  const offset = Math.max(0, params.offset ?? 0);
  url.searchParams.set("$limit", String(limit));
  url.searchParams.set("$offset", String(offset));
  url.searchParams.set("$order", "entityformdate DESC");

  const whereClauses = ["entitystatus='Good Standing'"];
  if (params.city?.trim()) {
    const safeCity = params.city.trim().replace(/'/g, "''").toUpperCase();
    whereClauses.push(`upper(principalcity)='${safeCity}'`);
  }
  url.searchParams.set("$where", whereClauses.join(" AND "));

  if (params.q?.trim()) {
    url.searchParams.set("$q", params.q.trim());
  }

  const fetcher = params.fetchImpl ?? fetch;
  const response = await fetcher(url.toString(), {
    headers: {
      "X-App-Token": token,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(params.timeoutMs ?? 20_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Colorado SOS API authentication failed (HTTP ${response.status}). Check COLORADO_SOS_APP_TOKEN.`,
    );
  }
  if (response.status === 429) {
    throw new Error("Colorado SOS API rate limit reached (HTTP 429).");
  }
  if (!response.ok) {
    throw new Error(
      `Colorado SOS API request failed with HTTP ${response.status}.`,
    );
  }

  const body = (await response.json()) as ColoradoSosRawEntity[];
  return {
    entities: Array.isArray(body) ? body : [],
    httpStatus: response.status,
  };
}
