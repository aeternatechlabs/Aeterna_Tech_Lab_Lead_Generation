import { isAggregatorHost } from "./tavily.client";

export const SAM_GOV_ENTITIES_URL =
  "https://api.sam.gov/entity-information/v3/entities";

export interface SamGovRawEntity {
  entityRegistration?: {
    ueiSAM?: string;
    cageCode?: string;
    legalBusinessName?: string;
    dbaName?: string;
    registrationStatus?: string;
    registrationDate?: string;
    registrationExpirationDate?: string;
  };
  coreData?: {
    entityInformation?: {
      entityURL?: string;
    };
    physicalAddress?: {
      addressLine1?: string;
      addressLine2?: string;
      city?: string;
      stateOrProvinceCode?: string;
      zipCode?: string;
      countryCode?: string;
    };
  };
  pointsOfContact?: {
    governmentBusinessPOC?: {
      firstName?: string;
      middleInitial?: string;
      lastName?: string;
      title?: string;
    };
    electronicBusinessPOC?: {
      firstName?: string;
      middleInitial?: string;
      lastName?: string;
      title?: string;
    };
  };
  [key: string]: unknown;
}

export interface NormalizedSamGovEntity {
  ueiSAM: string;
  cageCode?: string;
  legalBusinessName: string;
  dbaName?: string;
  registrationStatus: string;
  registrationDate?: Date;
  registrationExpirationDate?: Date;
  physicalAddress?: string;
  city?: string;
  stateOrProvince?: string;
  zipCode?: string;
  countryCode?: string;
  pocName?: string;
  pocTitle?: string;
  website?: string;
  websiteVerified: boolean;
  websiteStatus: string;
  enrichmentOutcome: "pending" | "completed_website_only";
  sourceUrl: string;
  leadScore: number;
  rawPayload: SamGovRawEntity;
}

function normalizeOptionalUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "NA" || trimmed === "-") return undefined;
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (!parsed.hostname || isAggregatorHost(parsed.hostname.toLowerCase())) {
      return undefined;
    }
    return parsed.origin;
  } catch {
    return undefined;
  }
}

function parseOptionalDate(raw?: string | null): Date | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function computeSamGovScore(params: {
  registrationStatus?: string;
  website?: string;
  pocName?: string;
  physicalAddress?: string;
  contactEmail?: string;
  contactPhone?: string;
}): number {
  let score = 0;
  if ((params.registrationStatus || "").toLowerCase() === "active") score += 25;
  if (params.physicalAddress) score += 10;
  if (params.pocName) score += 15;
  if (params.website) score += 20;
  if (params.contactEmail) score += 20;
  if (params.contactPhone) score += 10;
  return Math.min(100, Math.max(0, score));
}

export function normalizeSamGovEntity(
  raw: SamGovRawEntity,
): NormalizedSamGovEntity | null {
  const reg = raw.entityRegistration || {};
  const ueiSAM = String(reg.ueiSAM || "")
    .trim()
    .toUpperCase();
  const legalBusinessName = String(reg.legalBusinessName || "").trim();
  if (!ueiSAM || !legalBusinessName) return null;

  const addr = raw.coreData?.physicalAddress;
  const addressParts = [
    addr?.addressLine1,
    addr?.addressLine2,
    addr?.city,
    addr?.stateOrProvinceCode,
    addr?.zipCode,
    addr?.countryCode,
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  const physicalAddress =
    addressParts.length > 0 ? addressParts.join(", ") : undefined;

  const poc =
    raw.pointsOfContact?.electronicBusinessPOC ||
    raw.pointsOfContact?.governmentBusinessPOC;
  const pocNameParts = [poc?.firstName, poc?.middleInitial, poc?.lastName]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  const pocName = pocNameParts.length > 0 ? pocNameParts.join(" ") : undefined;
  const pocTitle = poc?.title?.trim() || undefined;

  const website = normalizeOptionalUrl(
    raw.coreData?.entityInformation?.entityURL,
  );
  const registrationStatus = String(reg.registrationStatus || "Active").trim();

  return {
    ueiSAM,
    cageCode: reg.cageCode?.trim() || undefined,
    legalBusinessName,
    dbaName: reg.dbaName?.trim() || undefined,
    registrationStatus,
    registrationDate: parseOptionalDate(reg.registrationDate),
    registrationExpirationDate: parseOptionalDate(
      reg.registrationExpirationDate,
    ),
    physicalAddress,
    city: addr?.city?.trim() || undefined,
    stateOrProvince: addr?.stateOrProvinceCode?.trim() || undefined,
    zipCode: addr?.zipCode?.trim() || undefined,
    countryCode: addr?.countryCode?.trim() || undefined,
    pocName,
    pocTitle,
    website,
    websiteVerified: Boolean(website),
    websiteStatus: website ? "website_active" : "no_website_found",
    enrichmentOutcome: website ? "completed_website_only" : "pending",
    sourceUrl: `https://sam.gov/search/?q=${encodeURIComponent(ueiSAM)}&index=ei`,
    leadScore: computeSamGovScore({
      registrationStatus,
      website,
      pocName,
      physicalAddress,
    }),
    rawPayload: raw,
  };
}

export async function fetchSamGovEntitiesPage(params: {
  page?: number;
  q?: string;
  state?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  entities: SamGovRawEntity[];
  totalRecords: number;
  httpStatus: number;
}> {
  const apiKey = process.env.SAM_GOV_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("SAM_GOV_API_KEY is missing in Backend/.env.");
  }

  const url = new URL(SAM_GOV_ENTITIES_URL);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("registrationStatus", "A");
  url.searchParams.set(
    "includeSections",
    "entityRegistration,coreData,pointsOfContact",
  );
  url.searchParams.set("page", String(Math.max(0, params.page ?? 0)));
  if (params.q?.trim()) {
    url.searchParams.set("legalBusinessName", params.q.trim());
  }
  if (params.state?.trim()) {
    url.searchParams.set(
      "physicalAddressProvinceOrStateCode",
      params.state.trim().toUpperCase(),
    );
  }

  const fetcher = params.fetchImpl ?? fetch;
  const response = await fetcher(url.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(params.timeoutMs ?? 20_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `SAM.gov API authentication failed (HTTP ${response.status}). Check SAM_GOV_API_KEY.`,
    );
  }
  if (response.status === 429) {
    throw new Error("SAM.gov API rate limit reached (HTTP 429).");
  }
  if (!response.ok) {
    throw new Error(`SAM.gov API request failed with HTTP ${response.status}.`);
  }

  const body = (await response.json()) as {
    entityData?: SamGovRawEntity[];
    totalRecords?: number;
  };
  const entities = Array.isArray(body.entityData) ? body.entityData : [];
  return {
    entities,
    totalRecords:
      typeof body.totalRecords === "number" ? body.totalRecords : entities.length,
    httpStatus: response.status,
  };
}
