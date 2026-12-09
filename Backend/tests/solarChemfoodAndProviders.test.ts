import { describe, expect, it, vi } from "vitest";
import { normalizeExaResults } from "../src/integrations/exa.client";
import { normalizeBraveResults } from "../src/integrations/brave.client";
import { normalizeSerperResults } from "../src/integrations/serper.client";
import { verifyGstinWithProvider } from "../src/integrations/gstProvider.client";
import type { SearchProvider } from "../src/integrations/searchProvider.interface";
import { searchWithProgressiveFallback } from "../src/services/searchProviderManager.service";
import { extractPublicContactsFromHtml } from "../src/services/enrichment.service";

describe("multi-provider search fallback, GST guard & Solar Chemfood fixture", () => {
  it("normalizes Exa, Brave, and Serper search results into common format", () => {
    const exa = normalizeExaResults(
      [{ title: "Solar Chemfood", url: "https://www.solarchemfood.com/", text: "Salt & chemical manufacturer" }],
      "Solar Chemfood Industries",
      "req-1",
    );
    expect(exa[0].provider).toBe("exa");
    expect(exa[0].domain).toBe("solarchemfood.com");

    const brave = normalizeBraveResults(
      [{ title: "Solar Chemfood", url: "https://solarchemfood.com/contact", description: "Contact Gujarat" }],
      "Solar Chemfood Industries",
    );
    expect(brave[0].provider).toBe("brave");
    expect(brave[0].domain).toBe("solarchemfood.com");

    const serper = normalizeSerperResults(
      [{ title: "Solar Chemfood", link: "https://solarchemfood.com/", snippet: "Official site" }],
      "Solar Chemfood Industries",
    );
    expect(serper[0].provider).toBe("serper");
    expect(serper[0].domain).toBe("solarchemfood.com");
  });

  it("runs progressive fallback (Exa -> Brave -> Serper -> Tavily) and stops early on verified match for Solar Chemfood Industries", async () => {
    const serperSpy = vi.fn();
    const tavilySpy = vi.fn();

    const mockExa: SearchProvider = {
      name: "exa",
      isConfigured: () => false,
      search: async () => ({
        provider: "exa",
        status: "not_configured",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
      }),
    };

    const mockBrave: SearchProvider = {
      name: "brave",
      isConfigured: () => true,
      search: async (query) => ({
        provider: "brave",
        status: "ok",
        results: [
          {
            provider: "brave",
            title: "Solar Chemfood Industries — Official Website",
            url: "https://www.solarchemfood.com/",
            domain: "solarchemfood.com",
            snippet: "Manufacturer of industrial salt and bromine chemicals in Gujarat, India.",
            query,
            retrievedAt: new Date().toISOString(),
          },
          {
            // Ensure image reference URL is never picked as an official company domain
            provider: "brave",
            title: "Solar Chemfood image",
            url: "https://images.openai.com/static-rsc-4/example",
            domain: "images.openai.com",
            snippet: "Image",
            query,
            retrievedAt: new Date().toISOString(),
          },
        ],
        creditsUsed: 1,
        durationMs: 180,
      }),
    };

    const mockSerper: SearchProvider = {
      name: "serper",
      isConfigured: () => true,
      search: serperSpy,
    };

    const mockTavily: SearchProvider = {
      name: "tavily",
      isConfigured: () => true,
      search: tavilySpy,
    };

    const outcome = await searchWithProgressiveFallback({
      query: '"Solar Chemfood Industries" official website India',
      entityName: "Solar Chemfood Industries",
      providersOverride: [mockExa, mockBrave, mockSerper, mockTavily],
    });

    expect(outcome.providerUsed).toBe("brave");
    expect(outcome.picked?.origin).toBe("https://www.solarchemfood.com");
    expect(outcome.picked?.verified).toBe(true);
    expect(outcome.totalCreditsUsed).toBe(1);
    expect(serperSpy).not.toHaveBeenCalled();
    expect(tavilySpy).not.toHaveBeenCalled();

    // Verify extraction on Solar Chemfood fixture HTML
    const fixtureHtml = `
      <footer>
        <script type="application/ld+json">
          {"@type":"Organization","name":"Solar Chemfood Industries","email":"info@solarchemfood.com","telephone":"+91 2836 221234"}
        </script>
        <a href="mailto:sales@solarchemfood.com">sales@solarchemfood.com</a>
        <a href="tel:+919825012345">+91 98250 12345</a>
      </footer>
    `;
    const contacts = extractPublicContactsFromHtml(fixtureHtml);
    expect(contacts.emails).toContain("info@solarchemfood.com");
    expect(contacts.emails).toContain("sales@solarchemfood.com");
    expect(contacts.phones).toContain("+919825012345");
  });

  it("enforces GSTIN format validation and credentials_required guard without scraping", async () => {
    const invalid = await verifyGstinWithProvider("INVALID123");
    expect(invalid.status).toBe("invalid_format");
    expect(invalid.formatValid).toBe(false);

    const unconfigured = await verifyGstinWithProvider("27AAPFU0939F1ZV");
    expect(unconfigured.formatValid).toBe(true);
    expect(unconfigured.status).toBe("credentials_required");
  });
});
