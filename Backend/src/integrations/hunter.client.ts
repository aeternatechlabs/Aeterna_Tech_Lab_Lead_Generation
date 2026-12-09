export interface HunterDomainEmail {
  email: string;
  type: "generic" | "personal";
  confidence: number;
}

const GENERIC_PREFIXES = new Set([
  "info",
  "contact",
  "sales",
  "support",
  "business",
  "hello",
  "enquiry",
  "enquiries",
  "admin",
  "office",
]);

export async function searchHunterDomainEmails(
  domain: string,
): Promise<HunterDomainEmail[]> {
  const apiKey = process.env.HUNTER_API_KEY?.trim();
  if (!apiKey || !domain) return [];

  const url = new URL("https://api.hunter.io/v2/domain-search");
  url.searchParams.set("domain", domain);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("limit", "5");

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];

  const json = (await res.json()) as {
    data?: {
      emails?: Array<{
        value?: string;
        type?: string;
        confidence?: number;
      }>;
    };
  };

  const rawEmails = json.data?.emails || [];
  return rawEmails
    .filter((e) => typeof e.value === "string" && e.value.includes("@"))
    .map((e) => {
      const email = e.value!.trim().toLowerCase();
      const localPart = email.split("@")[0] || "";
      const isGeneric =
        e.type === "generic" || GENERIC_PREFIXES.has(localPart);
      return {
        email,
        type: (isGeneric ? "generic" : "personal") as "generic" | "personal",
        confidence: Math.min(1, Math.max(0, (e.confidence ?? 60) / 100)),
      };
    })
    .sort((a, b) => (a.type === "generic" ? -1 : b.type === "generic" ? 1 : 0));
}
