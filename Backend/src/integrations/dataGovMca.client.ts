import type { CompanyIngestionInput } from "../services/deduplication.service";

export const DATA_GOV_MCA_RESOURCE_ID = "4dbe5667-7b6b-41d7-82af-211562424d9a";
const DATA_GOV_BASE_URL = "https://api.data.gov.in/resource";

export interface DataGovMcaRawRecord {
  CIN?: string;
  CompanyName?: string;
  CompanyROCcode?: string;
  CompanyCategory?: string;
  CompanySubCategory?: string;
  CompanyClass?: string;
  AuthorizedCapital?: string | number;
  PaidupCapital?: string | number;
  CompanyRegistrationdate_date?: string;
  Registered_Office_Address?: string;
  Listingstatus?: string;
  CompanyStatus?: string;
  CompanyStateCode?: string;
  nic_code?: string;
  CompanyIndustrialClassification?: string;
  [key: string]: unknown;
}

export interface DataGovMcaMetadata {
  resourceId: string;
  resourceTitle?: string;
  publishingOrg?: string;
  sourcePublishedAt?: Date;
  sourceUpdatedAt?: Date;
  sourceFrequency?: string;
  totalRecords?: number;
}

interface DataGovApiResponse {
  records?: DataGovMcaRawRecord[];
  total?: number;
  count?: number;
  status?: string;
  message?: string;
  title?: string;
  org?: string[] | string;
  created_date?: string;
  updated_date?: string;
  frequency?: string;
  index_name?: string;
}

function parseOptionalIsoDate(raw?: string): Date | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "NA" || trimmed === "-") return undefined;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function parseDataGovSourceMetadata(
  body: DataGovApiResponse,
): DataGovMcaMetadata {
  const orgValue = Array.isArray(body.org)
    ? body.org.filter(Boolean).join(", ")
    : typeof body.org === "string"
    ? body.org.trim()
    : undefined;

  return {
    resourceId: body.index_name?.trim() || DATA_GOV_MCA_RESOURCE_ID,
    resourceTitle: body.title?.trim() || undefined,
    publishingOrg: orgValue || undefined,
    sourcePublishedAt: parseOptionalIsoDate(body.created_date),
    sourceUpdatedAt: parseOptionalIsoDate(body.updated_date),
    sourceFrequency: body.frequency?.trim() || undefined,
    totalRecords: typeof body.total === "number" ? body.total : undefined,
  };
}

function parseOptionalNumber(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/,/g, "").trim();
    if (!cleaned) return undefined;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function parseIndianRegistrationDate(raw?: string): Date | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "NA" || trimmed === "-") return undefined;

  // Handle DD-MM-YYYY or DD/MM/YYYY
  const dmy = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}T00:00:00.000Z`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? undefined : d;
  }

  // Handle YYYY-MM-DD or ISO timestamps
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function mapDataGovRecordToCompanyInput(
  record: DataGovMcaRawRecord,
): CompanyIngestionInput | null {
  const legalName = String(record.CompanyName || "").trim();
  const cin = String(record.CIN || "").trim().toUpperCase();
  if (!legalName || !cin) return null;

  return {
    source: "data_gov_mca",
    sourceRecordId: cin,
    rawPayload: record,
    legalName,
    cin,
    companyClass: record.CompanyClass?.trim(),
    category: record.CompanyCategory?.trim(),
    subCategory: record.CompanySubCategory?.trim(),
    rocCode: record.CompanyROCcode?.trim(),
    authorizedCapital: parseOptionalNumber(record.AuthorizedCapital),
    paidUpCapital: parseOptionalNumber(record.PaidupCapital),
    incorporationDate: parseIndianRegistrationDate(
      record.CompanyRegistrationdate_date,
    ),
    companyStatus: record.CompanyStatus?.trim(),
    listingStatus: record.Listingstatus?.trim(),
    nicCode: record.nic_code ? String(record.nic_code).trim() : undefined,
    industrialClassification: record.CompanyIndustrialClassification?.trim(),
    registeredAddress: record.Registered_Office_Address?.trim(),
    state: record.CompanyStateCode?.trim(),
  };
}

export async function fetchDataGovMcaPage(params: {
  limit: number;
  offset: number;
  stateCode?: string;
  timeoutMs?: number;
}): Promise<{
  records: DataGovMcaRawRecord[];
  total: number;
  httpStatus: number;
  message?: string;
  metadata: DataGovMcaMetadata;
}> {
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey) {
    throw new Error("DATA_GOV_API_KEY is missing from environment variables.");
  }

  const url = new URL(`${DATA_GOV_BASE_URL}/${DATA_GOV_MCA_RESOURCE_ID}`);
  url.searchParams.set("api-key", apiKey);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(params.limit));
  url.searchParams.set("offset", String(params.offset));
  if (params.stateCode && params.stateCode !== "ALL_INDIA") {
    url.searchParams.set(
      "filters[CompanyStateCode]",
      params.stateCode.trim().toLowerCase(),
    );
  }

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(params.timeoutMs ?? 55_000),
  });

  if (response.status === 429 || response.status >= 500) {
    throw new Error(
      `data.gov.in temporary failure (HTTP ${response.status}) — eligible for retry`,
    );
  }

  if (!response.ok) {
    throw new Error(`data.gov.in request failed with HTTP ${response.status}`);
  }

  const body = (await response.json()) as DataGovApiResponse;
  const records = Array.isArray(body.records) ? body.records : [];
  const total = typeof body.total === "number" ? body.total : records.length;

  return {
    records,
    total,
    httpStatus: response.status,
    message: body.message,
    metadata: parseDataGovSourceMetadata(body),
  };
}

export async function fetchDataGovMcaMetadata(
  timeoutMs = 20_000,
): Promise<DataGovMcaMetadata> {
  const page = await fetchDataGovMcaPage({
    limit: 1,
    offset: 0,
    timeoutMs,
  });
  return page.metadata;
}
