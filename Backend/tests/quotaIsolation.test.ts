import { afterEach, describe, expect, it, vi } from "vitest";

const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }));

vi.mock("../src/config/redis", () => ({
  redis: {
    status: "ready",
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    mget: vi.fn(async (...keys: string[]) => keys.map((k) => store.get(k) ?? null)),
    set: vi.fn(async (k: string, v: string) => {
      store.set(k, v);
      return "OK";
    }),
    setex: vi.fn(async (k: string, _ttl: number, v: string) => {
      store.set(k, v);
      return "OK";
    }),
    incr: vi.fn(async (k: string) => {
      const next = Number(store.get(k) || 0) + 1;
      store.set(k, String(next));
      return next;
    }),
    incrby: vi.fn(async (k: string, amt: number) => {
      const next = Number(store.get(k) || 0) + amt;
      store.set(k, String(next));
      return next;
    }),
    lpush: vi.fn(async () => 1),
    ltrim: vi.fn(async () => "OK"),
    ttl: vi.fn(async () => 60),
    expire: vi.fn(async () => 1),
  },
}));

import { extractWithTavily } from "../src/integrations/tavily.client";
import { searchWithProgressiveFallback } from "../src/services/searchProviderManager.service";
import {
  getAutomationConfig,
  getProviderHealthState,
  isProviderAvailable,
  markProviderQuotaExhausted,
  pauseGlobalAutomation,
  recoverGlobalAutomationFromProviderPause,
  resetProviderHealth,
  updateAutomationConfig,
} from "../src/services/providerBudget.service";

describe("Provider-Specific Quota Isolation & Recovery", () => {
  const originalFetch = globalThis.fetch;
  const originalTavilyKey = process.env.TAVILY_API_KEY;
  const originalExaKey = process.env.EXA_API_KEY;
  const originalSerperKey = process.env.SERPER_API_KEY;

  afterEach(() => {
    store.clear();
    globalThis.fetch = originalFetch;
    if (originalTavilyKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = originalTavilyKey;
    if (originalExaKey === undefined) delete process.env.EXA_API_KEY;
    else process.env.EXA_API_KEY = originalExaKey;
    if (originalSerperKey === undefined) delete process.env.SERPER_API_KEY;
    else process.env.SERPER_API_KEY = originalSerperKey;
    vi.restoreAllMocks();
  });

  it("disables only Tavily on HTTP 432 without disabling global automation", async () => {
    await updateAutomationConfig({ automationEnabled: true });
    process.env.TAVILY_API_KEY = "tvly_test_key";

    const fetchMock = vi.fn(async () => new Response("Quota exceeded", { status: 432 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const extractRes = await extractWithTavily(["https://example.com"]);
    expect(extractRes.results).toEqual([]);
    expect(extractRes.creditsUsed).toBe(0);

    const tavilyState = await getProviderHealthState("tavily");
    expect(tavilyState.enabled).toBe(false);
    expect(tavilyState.quotaExhausted).toBe(true);
    expect(tavilyState.providerStatus).toBe("quota_exhausted");
    expect(await isProviderAvailable("tavily")).toBe(false);

    const cfg = await getAutomationConfig();
    expect(cfg.automationEnabled).toBe(true);

    // Subsequent call must NOT hit Tavily HTTP endpoint
    await extractWithTavily(["https://example.com"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("continues progressive search via Exa/Serper while Tavily is quota-exhausted", async () => {
    await markProviderQuotaExhausted("tavily", "HTTP 432");
    process.env.EXA_API_KEY = "exa_test";
    process.env.SERPER_API_KEY = "serper_test";
    process.env.TAVILY_API_KEY = "tavily_test";

    const fetchMock = vi.fn(async (url: string | URL) => {
      const target = String(url);
      if (target.includes("api.exa.ai")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                title: "Acme Tech Official",
                url: "https://acmetech.in",
                text: "Acme Tech Pune",
              },
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected provider call: ${target}`);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const searchRes = await searchWithProgressiveFallback({
      query: "Acme Tech Pune official website",
      entityName: "Acme Tech",
    });

    expect(searchRes.picked?.item.url).toContain("acmetech.in");
    expect(searchRes.providerUsed).toBe("exa");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await resetProviderHealth("tavily");
  });

  it("recovers legacy Tavily pause idempotently while preserving explicit global pause", async () => {
    store.set(
      "config:enrichment:automation",
      JSON.stringify({
        automationEnabled: false,
        dailyCreditBudget: 2000,
        monthlyCreditBudget: 20000,
        dispatcherBatchSize: 25,
        concurrency: 3,
      }),
    );

    const rec1 = await recoverGlobalAutomationFromProviderPause();
    expect(rec1.recovered).toBe(true);
    expect(rec1.config.automationEnabled).toBe(true);

    const rec2 = await recoverGlobalAutomationFromProviderPause();
    expect(rec2.recovered).toBe(false);
    expect(rec2.config.automationEnabled).toBe(true);

    await pauseGlobalAutomation("Admin emergency maintenance");
    const rec3 = await recoverGlobalAutomationFromProviderPause();
    expect(rec3.recovered).toBe(false);
    expect(rec3.config.automationEnabled).toBe(false);
    expect(rec3.config.globalPauseReason).toBe("Admin emergency maintenance");
  });

  it("honours provider-specific retry-after cooldown without pausing global automation", async () => {
    store.set("provider:health:exa", JSON.stringify({
      provider: "exa",
      enabled: true,
      providerStatus: "rate_limited",
      quotaExhausted: false,
      disabledReason: "rate_limited",
      nextRetryAt: new Date(Date.now() + 60_000).toISOString(),
      dailyUsage: 0,
      monthlyUsage: 0,
    }));

    expect(await isProviderAvailable("exa")).toBe(false);
    expect((await getAutomationConfig()).automationEnabled).toBe(true);

    store.set("provider:health:exa", JSON.stringify({
      provider: "exa",
      enabled: true,
      providerStatus: "rate_limited",
      quotaExhausted: false,
      disabledReason: "rate_limited",
      nextRetryAt: new Date(Date.now() - 1_000).toISOString(),
      dailyUsage: 0,
      monthlyUsage: 0,
    }));
    expect(await isProviderAvailable("exa")).toBe(true);
  });
});
