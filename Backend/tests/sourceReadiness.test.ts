import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SOURCE_DEFINITIONS } from "../src/constants/sources.constants";
import { resolveSourceConfigStatus } from "../src/services/sourceSeed.service";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("live connector readiness", () => {
  it("keeps Startup India and UDYAM disabled until an authorized API/data feed is available", () => {
    expect(resolveSourceConfigStatus("startup_india")).toBe("permission_required");
    expect(resolveSourceConfigStatus("udyam")).toBe("permission_required");
  });

  it("does not classify Google Places as a persistent CRM bulk-import feed", () => {
    vi.stubEnv("GOOGLE_PLACES_APPROVED", "true");
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    expect(resolveSourceConfigStatus("google_places")).toBe("storage_restricted");
  });

  it("classifies GST GSP as a single-record lookup, not bulk discovery", () => {
    vi.stubEnv("GST_API_KEY", "test-key");
    vi.stubEnv("GST_PROVIDER_BASE_URL", "https://provider.example");
    expect(resolveSourceConfigStatus("gst_portal")).toBe("single_lookup_only");
  });

  it("does not mistake optional-provider credentials for an implemented ingestion adapter", () => {
    vi.stubEnv("FILESURE_API_KEY", "test-key");
    vi.stubEnv("INDIACOS_API_KEY", "test-key");
    expect(resolveSourceConfigStatus("filesure")).toBe("integration_pending");
    expect(resolveSourceConfigStatus("indiacos")).toBe("integration_pending");
  });

  it("reports the MCA connector configured only when its API key exists", () => {
    vi.stubEnv("DATA_GOV_API_KEY", "");
    expect(resolveSourceConfigStatus("data_gov_mca")).toBe("credentials_required");
    vi.stubEnv("DATA_GOV_API_KEY", "test-key");
    expect(resolveSourceConfigStatus("data_gov_mca")).toBe("configured");
  });

  it("lists Startup India and UDYAM as pending sources with truthful cadence notes", () => {
    const startup = DEFAULT_SOURCE_DEFINITIONS.find((source) => source.code === "startup_india");
    const udyam = DEFAULT_SOURCE_DEFINITIONS.find((source) => source.code === "udyam");
    expect(startup?.isEnabledByDefault).toBe(false);
    expect(startup?.cadenceNote).toContain("authorized data feed");
    expect(udyam?.isEnabledByDefault).toBe(false);
    expect(udyam?.cadenceNote).toContain("Data API does not exist");
  });
});
