import type { OrganisationSource } from "../types/organisation.types";

export type TruthfulCadence =
  | "monthly_snapshot"
  | "daily_sync"
  | "annual_cycle"
  | "on_demand"
  | "manual_import";

export interface SourceSeedMetadata {
  code: OrganisationSource;
  name: string;
  category:
    | "company_registry"
    | "local_business"
    | "education"
    | "gst_msme"
    | "enrichment";
  truthfulCadence: TruthfulCadence;
  cadenceNote: string;
  isEnabledByDefault: boolean;
  rateLimitConfig: {
    requestsPerMinute: number;
    dailyQuota?: number;
  };
}

export const DEFAULT_SOURCE_DEFINITIONS: SourceSeedMetadata[] = [
  {
    code: "data_gov_mca",
    name: "data.gov.in — MCA Company Master Data",
    category: "company_registry",
    truthfulCadence: "monthly_snapshot",
    cadenceNote:
      "Official OGD snapshot (resource 4dbe5667-7b6b-41d7-82af-211562424d9a). Typically refreshed monthly; does not include phone, email, or website.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 30, dailyQuota: 5000 },
  },
  {
    code: "startup_india",
    name: "Startup India / BHASKAR — Authorized Directory Feed",
    category: "company_registry",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Automated startup profile ingestion is disabled until Startup India grants an API or authorized data feed. The public DPIIT dataset currently provides aggregate counts, not a complete startup directory.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 10 },
  },
  {
    code: "filesure",
    name: "FileSure MCA API (Optional Paid)",
    category: "company_registry",
    truthfulCadence: "daily_sync",
    cadenceNote:
      "Provider-claimed daily MCA sync (~24h lag). Requires FILESURE_API_KEY and commercial storage confirmation.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 60 },
  },
  {
    code: "indiacos",
    name: "IndiaCos Business Registry API (Optional Paid)",
    category: "company_registry",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Company/LLP/GST lookup API (₹0.40/call). Requires INDIACOS_API_KEY.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 60 },
  },
  {
    code: "aishe",
    name: "AISHE / UGC / AICTE Higher Education Directory",
    category: "education",
    truthfulCadence: "annual_cycle",
    cadenceNote:
      "AISHE updates annually; UGC/AICTE update periodically via official portals and CSV/Excel imports.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 30 },
  },
  {
    code: "osm_extract",
    name: "OpenStreetMap India Extract (ODbL)",
    category: "local_business",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Permitted ODbL regional extract import with OpenStreetMap attribution. Public Overpass server is never bulk-polled.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 20 },
  },
  {
    code: "csv_import",
    name: "Permitted CSV / Excel Bulk Import",
    category: "local_business",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Admin-uploaded permitted datasets for shops, MSMEs, or colleges.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 60 },
  },
  {
    code: "tavily",
    name: "Tavily Web Search & Extract",
    category: "enrichment",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Final search fallback and extract fallback. Search results are not legal registration proof.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 60, dailyQuota: 500 },
  },
  {
    code: "exa",
    name: "Exa AI Semantic Search",
    category: "enrichment",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Primary company website discovery provider (requires EXA_API_KEY).",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 120, dailyQuota: 1000 },
  },
  {
    code: "brave",
    name: "Brave Search API",
    category: "enrichment",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Independent web search fallback (requires BRAVE_API_KEY).",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 120, dailyQuota: 1000 },
  },
  {
    code: "serper",
    name: "Serper Google Search API",
    category: "enrichment",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Google-index search fallback (requires SERPER_API_KEY).",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 120, dailyQuota: 1000 },
  },
  {
    code: "firecrawl",
    name: "Firecrawl Web Extraction",
    category: "enrichment",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Contact-page scrape fallback after direct HTTP (requires FIRECRAWL_API_KEY).",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 10, dailyQuota: 500 },
  },
  {
    code: "gst_portal",
    name: "Authorized GST Taxpayer Lookup (GSP)",
    category: "gst_msme",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Single-GSTIN taxpayer verification via authorized GSP API (requires GST_API_KEY & GST_PROVIDER_BASE_URL); not a bulk discovery feed.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 30 },
  },
  {
    code: "udyam",
    name: "data.gov.in — UDYAM MSME Registered Units",
    category: "gst_msme",
    truthfulCadence: "manual_import",
    cadenceNote:
      "The published unit-level resource currently reports that its Data API does not exist; an API request or authorized export is required before automated ingestion.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 10 },
  },
  {
    code: "indiamart",
    name: "IndiaMART Supplier Directory",
    category: "local_business",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Disabled: requires written commercial API/data agreement before automated extraction.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 10 },
  },
  {
    code: "justdial",
    name: "Justdial Business Listings",
    category: "local_business",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Disabled: published terms prohibit automated scraping without explicit API authorization.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 10 },
  },
  {
    code: "linkedin",
    name: "LinkedIn Company Profiles",
    category: "enrichment",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Public profile URL reference only; automated scraping/login is disabled.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 10 },
  },
  {
    code: "ugc",
    name: "UGC Recognized Universities Directory",
    category: "education",
    truthfulCadence: "annual_cycle",
    cadenceNote:
      "Official University Grants Commission recognized university lists (ugc.gov.in) imported via official published datasets.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 20 },
  },
  {
    code: "aicte",
    name: "AICTE Approved Technical Institutions",
    category: "education",
    truthfulCadence: "annual_cycle",
    cadenceNote:
      "Official AICTE approved institution directories (aicte-india.org) imported via official published exports.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 20 },
  },
  {
    code: "nirf",
    name: "NIRF Institutional Rankings",
    category: "education",
    truthfulCadence: "annual_cycle",
    cadenceNote:
      "Supplementary annual rankings from nirfindia.org. Not a complete nationwide registry.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 20 },
  },
  {
    code: "google_places",
    name: "Google Places API (New)",
    category: "local_business",
    truthfulCadence: "on_demand",
    cadenceNote:
      "Optional licensed local business discovery with strict X-Goog-FieldMask. Disabled until GOOGLE_PLACES_API_KEY & GOOGLE_PLACES_APPROVED=true.",
    isEnabledByDefault: false,
    rateLimitConfig: { requestsPerMinute: 30, dailyQuota: 200 },
  },
  {
    code: "state_directory",
    name: "State Govt / DIC Business & Education Datasets",
    category: "local_business",
    truthfulCadence: "manual_import",
    cadenceNote:
      "Permitted state government industrial, DIC, and higher-education directories imported via structured CSV/JSON.",
    isEnabledByDefault: true,
    rateLimitConfig: { requestsPerMinute: 30 },
  },
];

export const LEAD_SCORE_WEIGHTS = {
  REGISTRATION_FRESHNESS_MAX: 20,
  SOURCE_RELIABILITY_MAX: 20,
  DATA_COMPLETENESS_MAX: 20,
  CONTACT_AVAILABILITY_MAX: 15,
  VERIFICATION_CONFIDENCE_MAX: 10,
  WEBSITE_AVAILABILITY_MAX: 10,
  ACTIVITY_STATUS_MAX: 5,
} as const;

export interface IndiaStateConfig {
  code: string;
  name: string;
  displayName: string;
  apiFilterValue: string;
  type: "state" | "ut";
  enabled: boolean;
}

/**
 * Complete 28 Indian States + 8 Union Territories (36 total) mapped to
 * verified CompanyStateCode keyword filter values on data.gov.in resource 4dbe5667.
 */
export const INDIA_STATE_CONFIGS: IndiaStateConfig[] = [
  { code: "AP", name: "Andhra Pradesh", displayName: "Andhra Pradesh", apiFilterValue: "andhra pradesh", type: "state", enabled: true },
  { code: "AR", name: "Arunachal Pradesh", displayName: "Arunachal Pradesh", apiFilterValue: "arunachal pradesh", type: "state", enabled: true },
  { code: "AS", name: "Assam", displayName: "Assam", apiFilterValue: "assam", type: "state", enabled: true },
  { code: "BR", name: "Bihar", displayName: "Bihar", apiFilterValue: "bihar", type: "state", enabled: true },
  { code: "CG", name: "Chhattisgarh", displayName: "Chhattisgarh", apiFilterValue: "chattisgarh", type: "state", enabled: true },
  { code: "GA", name: "Goa", displayName: "Goa", apiFilterValue: "goa", type: "state", enabled: true },
  { code: "GJ", name: "Gujarat", displayName: "Gujarat", apiFilterValue: "gujarat", type: "state", enabled: true },
  { code: "HR", name: "Haryana", displayName: "Haryana", apiFilterValue: "haryana", type: "state", enabled: true },
  { code: "HP", name: "Himachal Pradesh", displayName: "Himachal Pradesh", apiFilterValue: "himachal pradesh", type: "state", enabled: true },
  { code: "JH", name: "Jharkhand", displayName: "Jharkhand", apiFilterValue: "jharkhand", type: "state", enabled: true },
  { code: "KA", name: "Karnataka", displayName: "Karnataka", apiFilterValue: "karnataka", type: "state", enabled: true },
  { code: "KL", name: "Kerala", displayName: "Kerala", apiFilterValue: "kerala", type: "state", enabled: true },
  { code: "MP", name: "Madhya Pradesh", displayName: "Madhya Pradesh", apiFilterValue: "madhya pradesh", type: "state", enabled: true },
  { code: "MH", name: "Maharashtra", displayName: "Maharashtra", apiFilterValue: "maharashtra", type: "state", enabled: true },
  { code: "MN", name: "Manipur", displayName: "Manipur", apiFilterValue: "manipur", type: "state", enabled: true },
  { code: "ML", name: "Meghalaya", displayName: "Meghalaya", apiFilterValue: "meghalaya", type: "state", enabled: true },
  { code: "MZ", name: "Mizoram", displayName: "Mizoram", apiFilterValue: "mizoram", type: "state", enabled: true },
  { code: "NL", name: "Nagaland", displayName: "Nagaland", apiFilterValue: "nagaland", type: "state", enabled: true },
  { code: "OD", name: "Odisha", displayName: "Odisha (Orissa)", apiFilterValue: "orissa", type: "state", enabled: true },
  { code: "PB", name: "Punjab", displayName: "Punjab", apiFilterValue: "punjab", type: "state", enabled: true },
  { code: "RJ", name: "Rajasthan", displayName: "Rajasthan", apiFilterValue: "rajasthan", type: "state", enabled: true },
  { code: "SK", name: "Sikkim", displayName: "Sikkim", apiFilterValue: "sikkim", type: "state", enabled: true },
  { code: "TN", name: "Tamil Nadu", displayName: "Tamil Nadu", apiFilterValue: "tamil nadu", type: "state", enabled: true },
  { code: "TS", name: "Telangana", displayName: "Telangana", apiFilterValue: "telangana", type: "state", enabled: true },
  { code: "TR", name: "Tripura", displayName: "Tripura", apiFilterValue: "tripura", type: "state", enabled: true },
  { code: "UP", name: "Uttar Pradesh", displayName: "Uttar Pradesh", apiFilterValue: "uttar pradesh", type: "state", enabled: true },
  { code: "UK", name: "Uttarakhand", displayName: "Uttarakhand", apiFilterValue: "uttarakhand", type: "state", enabled: true },
  { code: "WB", name: "West Bengal", displayName: "West Bengal", apiFilterValue: "west bengal", type: "state", enabled: true },
  // 8 Union Territories
  { code: "AN", name: "Andaman and Nicobar Islands", displayName: "Andaman & Nicobar Islands", apiFilterValue: "andaman and nicobar islands", type: "ut", enabled: true },
  { code: "CH", name: "Chandigarh", displayName: "Chandigarh", apiFilterValue: "chandigarh", type: "ut", enabled: true },
  { code: "DN", name: "Dadra and Nagar Haveli", displayName: "Dadra & Nagar Haveli", apiFilterValue: "dadra & nagar haveli", type: "ut", enabled: true },
  { code: "DD", name: "Daman and Diu", displayName: "Daman & Diu", apiFilterValue: "daman and diu", type: "ut", enabled: true },
  { code: "DL", name: "Delhi", displayName: "Delhi (NCT)", apiFilterValue: "delhi", type: "ut", enabled: true },
  { code: "JK", name: "Jammu and Kashmir", displayName: "Jammu & Kashmir", apiFilterValue: "jammu & kashmir", type: "ut", enabled: true },
  { code: "LA", name: "Ladakh", displayName: "Ladakh", apiFilterValue: "ladakh", type: "ut", enabled: true },
  { code: "LD", name: "Lakshadweep", displayName: "Lakshadweep", apiFilterValue: "lakshadweep", type: "ut", enabled: true },
  { code: "PY", name: "Puducherry", displayName: "Puducherry (Pondicherry)", apiFilterValue: "pondicherry", type: "ut", enabled: true },
];

export const INDIA_STATE_CODES_DATA_GOV = INDIA_STATE_CONFIGS.filter(
  (s) => s.enabled,
).map((s) => s.apiFilterValue);

export function findIndiaStateConfig(input: string): IndiaStateConfig | undefined {
  const clean = input.trim().toLowerCase();
  return INDIA_STATE_CONFIGS.find(
    (s) =>
      s.code.toLowerCase() === clean ||
      s.apiFilterValue.toLowerCase() === clean ||
      s.name.toLowerCase() === clean,
  );
}
