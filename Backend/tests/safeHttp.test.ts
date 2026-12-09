import { describe, expect, it } from "vitest";
import { validatePublicHttpUrl } from "../src/utils/safeHttp";

describe("safe HTTP destination validation", () => {
  it.each([
    "http://127.0.0.1/admin",
    "http://10.0.0.8/",
    "http://172.16.0.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://0.0.0.0/",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:127.0.0.1]/",
    "file:///etc/passwd",
    "http://user:pass@example.com/",
  ])("rejects prohibited destination %s", async (url) => {
    await expect(validatePublicHttpUrl(url)).resolves.toBe(false);
  });

  it("accepts a public IP literal without requiring an external DNS lookup", async () => {
    await expect(validatePublicHttpUrl("https://8.8.8.8/dns-query")).resolves.toBe(true);
  });
});