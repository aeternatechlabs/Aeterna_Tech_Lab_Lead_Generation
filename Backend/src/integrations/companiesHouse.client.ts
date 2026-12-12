export const COMPANIES_HOUSE_BASE_URL =
  "https://api.company-information.service.gov.uk";

export interface CompaniesHouseAddress {
  address_line_1?: string;
  address_line_2?: string;
  locality?: string;
  region?: string;
  postal_code?: string;
  country?: string;
}

export interface CompaniesHouseRawItem {
  company_name?: string;
  company_number?: string;
  company_status?: string;
  company_type?: string;
  kind?: string;
  date_of_creation?: string;
  registered_office_address?: CompaniesHouseAddress;
  sic_codes?: string[];
  links?: {
    company_profile?: string;
  };
  [key: string]: unknown;
}

export interface NormalizedCompaniesHouseRecord {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType?: string;
  dateOfCreation?: Date;
  registeredAddress?: string;
  locality?: string;
  region?: string;
  postalCode?: string;
  sicCodes: string[];
  sourceUrl: string;
  leadScore: number;
  rawPayload: CompaniesHouseRawItem;
}

export function formatCompaniesHouseAddress(
  addr?: CompaniesHouseAddress,
): string | undefined {
  if (!addr) return undefined;
  const parts = [
    addr.address_line_1,
    addr.address_line_2,
    addr.locality,
    addr.region,
    addr.postal_code,
    addr.country,
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

export function computeCompaniesHouseScore(params: {
  companyStatus?: string;
  sicCodes?: string[];
  registeredAddress?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
}): number {
  let score = 0;
  if ((params.companyStatus || "").toLowerCase() === "active") score += 25;
  if (params.sicCodes && params.sicCodes.length > 0) score += 15;
  if (params.registeredAddress) score += 10;
  if (params.website) score += 20;
  if (params.contactEmail) score += 20;
  if (params.contactPhone) score += 10;
  return Math.min(100, Math.max(0, score));
}

export function normalizeCompaniesHouseItem(
  item: CompaniesHouseRawItem,
): NormalizedCompaniesHouseRecord | null {
  const companyNumber = String(item.company_number || "")
    .trim()
    .toUpperCase();
  const companyName = String(item.company_name || "").trim();
  if (!companyNumber || !companyName) return null;

  const companyStatus = String(item.company_status || "active").trim();
  const registeredAddress = formatCompaniesHouseAddress(
    item.registered_office_address,
  );
  const sicCodes = Array.isArray(item.sic_codes)
    ? item.sic_codes.map((s) => String(s).trim()).filter(Boolean)
    : [];

  let dateOfCreation: Date | undefined;
  if (item.date_of_creation) {
    const parsed = new Date(item.date_of_creation);
    if (!Number.isNaN(parsed.getTime())) {
      dateOfCreation = parsed;
    }
  }

  const profilePath = item.links?.company_profile || `/company/${companyNumber}`;
  const sourceUrl = `https://find-and-update.company-information.service.gov.uk${profilePath.startsWith("/") ? profilePath : `/${profilePath}`}`;

  return {
    companyNumber,
    companyName,
    companyStatus,
    companyType: item.company_type ? String(item.company_type).trim() : undefined,
    dateOfCreation,
    registeredAddress,
    locality: item.registered_office_address?.locality?.trim() || undefined,
    region: item.registered_office_address?.region?.trim() || undefined,
    postalCode: item.registered_office_address?.postal_code?.trim() || undefined,
    sicCodes,
    sourceUrl,
    leadScore: computeCompaniesHouseScore({
      companyStatus,
      sicCodes,
      registeredAddress,
    }),
    rawPayload: item,
  };
}

export async function fetchCompaniesHousePage(params: {
  size?: number;
  startIndex?: number;
  query?: string;
  location?: string;
  companyStatus?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  items: CompaniesHouseRawItem[];
  hits: number;
  httpStatus: number;
}> {
  const apiKey = process.env.COMPANIES_HOUSE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("COMPANIES_HOUSE_API_KEY is missing in Backend/.env.");
  }

  const url = new URL(`${COMPANIES_HOUSE_BASE_URL}/advanced-search/companies`);
  const size = Math.min(100, Math.max(1, params.size ?? 25));
  const startIndex = Math.max(0, params.startIndex ?? 0);
  url.searchParams.set("size", String(size));
  url.searchParams.set("start_index", String(startIndex));
  url.searchParams.set("company_status", params.companyStatus?.trim() || "active");
  if (params.query?.trim()) {
    url.searchParams.set("company_name_includes", params.query.trim());
  }
  if (params.location?.trim()) {
    url.searchParams.set("location", params.location.trim());
  }

  const auth = Buffer.from(`${apiKey}:`).toString("base64");
  const fetcher = params.fetchImpl ?? fetch;
  const response = await fetcher(url.toString(), {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(params.timeoutMs ?? 20_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Companies House API authentication failed (HTTP ${response.status}). Check COMPANIES_HOUSE_API_KEY.`,
    );
  }
  if (response.status === 429) {
    throw new Error("Companies House API rate limit reached (HTTP 429).");
  }
  if (!response.ok) {
    throw new Error(
      `Companies House API request failed with HTTP ${response.status}.`,
    );
  }

  const body = (await response.json()) as {
    items?: CompaniesHouseRawItem[];
    hits?: number;
  };
  const items = Array.isArray(body.items) ? body.items : [];
  return {
    items,
    hits: typeof body.hits === "number" ? body.hits : items.length,
    httpStatus: response.status,
  };
}
