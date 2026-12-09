import { DEFAULT_SOURCE_DEFINITIONS } from "../constants/sources.constants";
import { Source } from "../models/Source";

export type SourceConfigStatus =
  | "configured"
  | "credentials_required"
  | "permission_required"
  | "manual_csv_only"
  | "mock_dev_only"
  | "storage_restricted"
  | "single_lookup_only"
  | "integration_pending";

export function resolveSourceConfigStatus(code: string): SourceConfigStatus {
  const mockEnabled = process.env.USE_MOCK_CONNECTORS === "true";

  switch (code) {
    case "data_gov_mca":
      return process.env.DATA_GOV_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "tavily":
      return process.env.TAVILY_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "exa":
      return process.env.EXA_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "brave":
      return process.env.BRAVE_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "serper":
      return process.env.SERPER_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "firecrawl":
      return process.env.FIRECRAWL_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "gst_portal":
      return process.env.GST_API_KEY?.trim() &&
        process.env.GST_PROVIDER_BASE_URL?.trim()
        ? "single_lookup_only"
        : "credentials_required";
    case "startup_india":
    case "udyam":
      return "permission_required";
    case "google_places":
      return "storage_restricted";
    case "hunter":
      return process.env.HUNTER_API_KEY?.trim()
        ? "configured"
        : "credentials_required";
    case "indiamart":
    case "justdial":
    case "linkedin":
      return "permission_required";
    case "filesure":
    case "indiacos":
      return "integration_pending";
    case "aishe":
      return mockEnabled ? "mock_dev_only" : "manual_csv_only";
    case "ugc":
    case "aicte":
    case "nirf":
    case "state_directory":
    case "osm_extract":
    case "csv_import":
      return "manual_csv_only";
    default:
      return "credentials_required";
  }
}

/**
 * Ensures every known data source exists in MongoDB without overwriting
 * admin toggles (isEnabled) or historical sync timestamps, while refreshing
 * live configurationStatus from environment variables.
 */
export async function ensureDefaultSourcesSeeded(): Promise<void> {
  for (const def of DEFAULT_SOURCE_DEFINITIONS) {
    const configurationStatus = resolveSourceConfigStatus(def.code);
    await Source.updateOne(
      { code: def.code },
      {
        $set: { configurationStatus },
        $setOnInsert: {
          code: def.code,
          name: def.name,
          category: def.category,
          isEnabled: def.isEnabledByDefault,
          truthfulCadence: def.truthfulCadence,
          cadenceNote: def.cadenceNote,
          rateLimitConfig: def.rateLimitConfig,
          totalRecordsImported: 0,
          consecutiveFailures: 0,
        },
      },
      { upsert: true },
    );
  }
}
