import { describe, expect, it } from "vitest";
import http from "node:http";
import express from "express";
import {
  assertKpppAllowedUrl,
  buildSafeKpppTenderUrl,
  checkKpppConnectivity,
  fetchKpppCategoryPage,
} from "../src/integrations/kppp.connector";
import {
  normalizeKpppRawTender,
  parseKpppDate,
  resolveKpppStatusLabel,
} from "../src/services/kppp.normalizer";
import kpppRoutes from "../src/routes/kppp.routes";

describe("KPPP Connector, Normalizer, and Security", () => {
  it("enforces HTTPS and allowed KPPP hostnames (SSRF protection)", () => {
    expect(() => assertKpppAllowedUrl("http://kppp.karnataka.gov.in/test")).toThrow(
      /HTTPS/i,
    );
    expect(() => assertKpppAllowedUrl("https://evil.example.com/api")).toThrow(
      /Disallowed KPPP host/i,
    );
    expect(() => assertKpppAllowedUrl("http://127.0.0.1:3000/admin")).toThrow();
    expect(buildSafeKpppTenderUrl(348980)).toBe(
      "https://kppp.karnataka.gov.in/#/portal/view-tender/348980",
    );
  });

  it("retrieves Works, Goods, and Services pages and handles pagination", async () => {
    const mockFetch: typeof fetch = async (url) => {
      const u = String(url);
      const isWorks = u.includes("/works/");
      return new Response(
        JSON.stringify([
          {
            id: isWorks ? 900001 : 900002,
            tenderNumber: isWorks ? "SYN/WORKS/01" : "SYN/GOODS/01",
            title: "Synthetic Test Tender",
            category: isWorks ? "WORKS" : "GOODS",
            status: "PUBLISHED",
            deptName: "Synthetic Dept",
          },
        ]),
        {
          status: 200,
          headers: {
            "content-type": "application/json",
            "x-total-count": "10",
            link: '<https://kppp.karnataka.gov.in/next>; rel="next"',
          },
        },
      );
    };

    const works = await fetchKpppCategoryPage({
      category: "Works",
      page: 0,
      size: 1,
      fetchImpl: mockFetch,
    });
    expect(works.items).toHaveLength(1);
    expect(works.totalCount).toBe(10);
    expect(works.hasNext).toBe(true);

    const conn = await checkKpppConnectivity(mockFetch);
    expect(conn.reachable).toBe(true);
    expect(conn.authRequired).toBe(false);
    expect(conn.totalWorksPublished).toBe(10);
  });

  it("reports authentication errors without retrying and retries transient 500s", async () => {
    const authFetch: typeof fetch = async () =>
      new Response("Unauthorized", { status: 401 });
    const conn = await checkKpppConnectivity(authFetch);
    expect(conn.reachable).toBe(false);
    expect(conn.authRequired).toBe(true);

    let attempts = 0;
    const flakyFetch: typeof fetch = async () => {
      attempts++;
      if (attempts < 2) {
        return new Response("Server busy", { status: 503 });
      }
      return new Response(JSON.stringify([{ id: 1, title: "Recovered" }]), {
        status: 200,
        headers: { "content-type": "application/json", "x-total-count": "1" },
      });
    };

    const res = await fetchKpppCategoryPage({
      category: "Services",
      maxRetries: 2,
      fetchImpl: flakyFetch,
    });
    expect(attempts).toBe(2);
    expect(res.items[0].title).toBe("Recovered");
  });

  it("normalizes dates, statuses, missing contacts, and score transparently", () => {
    const pub = parseKpppDate("08-12-2026 13:44:33");
    expect(pub?.toISOString()).toBe("2026-12-08T08:14:33.000Z");
    expect(parseKpppDate(null)).toBeNull();

    const now = new Date("2026-12-08T10:00:00.000Z");
    expect(
      resolveKpppStatusLabel("PUBLISHED", new Date("2026-12-09T10:00:00.000Z"), now),
    ).toBe("Closing Soon");
    expect(
      resolveKpppStatusLabel("PUBLISHED", new Date("2026-12-01T10:00:00.000Z"), now),
    ).toBe("Closed");
    expect(resolveKpppStatusLabel("AWARDED", null, now)).toBe("Awarded");

    const normalized = normalizeKpppRawTender(
      {
        id: 12345,
        tenderNumber: "SYN/2026/01",
        title: "Synthetic Water Supply Services",
        description: "Maintenance",
        ecv: 2500000,
        deptName: "Synthetic Water Dept",
        locationName: "Udupi Division",
        status: "PUBLISHED",
        publishedDate: "08-12-2026 10:00:00",
        tenderClosureDate: "20-12-2026 17:00:00",
      },
      "Services",
      undefined,
      now,
    );

    expect(normalized.district).toBe("Udupi");
    expect(normalized.contactEmail).toBeNull();
    expect(normalized.contactPhone).toBeNull();
    expect(normalized.leadScore).toBeGreaterThan(0);
    expect(normalized.leadScore).toBeLessThanOrEqual(100);
    expect(normalized.scoreBreakdown.length).toBe(4);
  });

  it("blocks unauthenticated requests to /api/kppp endpoints", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/kppp", kpppRoutes);
    app.use(
      (
        err: { statusCode?: number; message?: string },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        res.status(err.statusCode || 500).json({ success: false, message: err.message });
      },
    );

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const addr = server.address() as { port: number };
      const base = `http://127.0.0.1:${addr.port}/api/kppp`;

      const statusRes = await fetch(`${base}/status`);
      expect(statusRes.status).toBe(401);

      const syncRes = await fetch(`${base}/sync`, { method: "POST" });
      expect(syncRes.status).toBe(401);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
