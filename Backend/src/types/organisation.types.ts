export type OrganisationSource =
  | "mca"
  | "data_gov_mca"
  | "data_gov_pincode"
  | "filesure"
  | "indiacos"
  | "sandbox"
  | "ugc"
  | "aicte"
  | "aishe"
  | "nirf"
  | "collegedb"
  | "startup_india"
  | "gem"
  | "tavily"
  | "exa"
  | "brave"
  | "serper"
  | "firecrawl"
  | "hunter"
  | "gst_sp"
  | "gst_portal"
  | "udyam"
  | "osm_extract"
  | "google_places"
  | "state_directory"
  | "csv_import"
  | "indiamart"
  | "justdial"
  | "linkedin";

export type EntityType = "company" | "business" | "college";

export type ConnectorEntityType =
  | EntityType
  | "local_business"
  | "university"
  | "school"
  | "institution";

export type OrganisationCategory =
  | "company"
  | "llp"
  | "opc"
  | "startup"
  | "shop"
  | "local_business"
  | "manufacturer"
  | "wholesaler"
  | "service_provider"
  | "msme"
  | "gst_entity"
  | "university"
  | "college"
  | "school"
  | "government_organisation"
  | "supplier"
  | "other";

export type WebsiteStatus =
  | "website_found"
  | "no_website_found"
  | "unverified"
  | "website_needs_improvement";

export type VerificationStatus =
  | "unverified"
  | "pending_review"
  | "verified"
  | "stale"
  | "archived";

export type CrmLeadStage =
  | "new"
  | "enriched"
  | "qualified"
  | "contacted"
  | "converted"
  | "suppressed";

export interface ScoreBreakdownItem {
  factor: string;
  points: number;
  maxPoints: number;
  reason: string;
}

// Filters supplied by the admin when searching
export interface OrganisationSearchInput {
  query: string;
  source?: OrganisationSource;
  category?: OrganisationCategory;
  state?: string;
  page?: number;
  pageSize?: number;
}

// Standard format for results from different sources
export interface DiscoveredOrganisation {
  source: OrganisationSource;
  sourceRecordId?: string;

  name: string;
  category: OrganisationCategory;

  registrationNumber?: string;
  website?: string;
  websiteStatus: WebsiteStatus;

  email?: string;
  phone?: string;

  address?: string;
  city?: string;
  state?: string;
  country?: string;

  description?: string;

  sourceRecordUrl?: string;
  retrievedAt: string;
}

// Status of an individual data source
export interface OrganisationSourceStatus {
  source: OrganisationSource;
  available: boolean;
  message?: string;
  retrievedAt: string;
}

// Combined discovery response
export interface OrganisationDiscoveryResult {
  organisations: DiscoveredOrganisation[];
  sources: OrganisationSourceStatus[];

  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
}
