export interface HunterDomainEmail {
  email: string;
  type: "generic" | "personal";
  confidence: number;
  verificationStatus?: "verified" | "unverified" | "invalid" | "unknown";
  firstName?: string;
  lastName?: string;
  position?: string;
}

export interface HunterSearchResult {
  emails: HunterDomainEmail[];
  creditsUsed: number;
  httpStatus?: number;
  error?: string;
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

function mapHunterVerification(
  rawStatus?: string,
): "verified" | "unverified" | "invalid" | "unknown" {
  const s = String(rawStatus || "").trim().toLowerCase();
  if (s === "valid" || s === "verified") return "verified";
  if (s === "invalid") return "invalid";
  if (s === "accept_all" || s === "webmail" || s === "disposable") {
    return "unverified";
  }
  return "unknown";
}

export async function searchHunterDomainWithMeta(
  domain: string,
  fetchImpl: typeof fetch = fetch,
): Promise<HunterSearchResult> {
  const apiKey = process.env.HUNTER_API_KEY?.trim();
  if (!apiKey || !domain) {
    return {
      emails: [],
      creditsUsed: 0,
      error: !apiKey ? "HUNTER_API_KEY is not configured" : "Domain is required",
    };
  }

  const url = new URL("https://api.hunter.io/v2/domain-search");
  url.searchParams.set("domain", domain);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("limit", "5");

  try {
    const res = await fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return {
        emails: [],
        creditsUsed: 0,
        httpStatus: res.status,
        error: `Hunter domain-search failed with HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      data?: {
        emails?: Array<{
          value?: string;
          type?: string;
          confidence?: number;
          first_name?: string;
          last_name?: string;
          position?: string;
          verification?: { status?: string };
        }>;
      };
      meta?: { results?: number; calls?: { used?: number } };
    };

    const rawEmails = json.data?.emails || [];
    const emails = rawEmails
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
          verificationStatus: mapHunterVerification(e.verification?.status),
          firstName: e.first_name || undefined,
          lastName: e.last_name || undefined,
          position: e.position || undefined,
        };
      })
      .sort((a, b) => (a.type === "generic" ? -1 : b.type === "generic" ? 1 : 0));

    return {
      emails,
      creditsUsed: emails.length > 0 ? 1 : 0,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      emails: [],
      creditsUsed: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function findHunterPersonEmail(
  params: { domain: string; firstName: string; lastName: string },
  fetchImpl: typeof fetch = fetch,
): Promise<HunterSearchResult> {
  const apiKey = process.env.HUNTER_API_KEY?.trim();
  const domain = params.domain.trim();
  const firstName = params.firstName.trim();
  const lastName = params.lastName.trim();

  // Never call Email Finder without real first and last name + domain
  if (!apiKey || !domain || !firstName || !lastName) {
    return { emails: [], creditsUsed: 0 };
  }

  const url = new URL("https://api.hunter.io/v2/email-finder");
  url.searchParams.set("domain", domain);
  url.searchParams.set("first_name", firstName);
  url.searchParams.set("last_name", lastName);
  url.searchParams.set("api_key", apiKey);

  try {
    const res = await fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return {
        emails: [],
        creditsUsed: 0,
        httpStatus: res.status,
        error: `Hunter email-finder failed with HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      data?: {
        email?: string;
        score?: number;
        position?: string;
        verification?: { status?: string };
      };
    };

    const email = json.data?.email?.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { emails: [], creditsUsed: 0, httpStatus: res.status };
    }

    return {
      emails: [
        {
          email,
          type: "personal",
          confidence: Math.min(1, Math.max(0, (json.data?.score ?? 70) / 100)),
          verificationStatus: mapHunterVerification(
            json.data?.verification?.status,
          ),
          firstName,
          lastName,
          position: json.data?.position || undefined,
        },
      ],
      creditsUsed: 1,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      emails: [],
      creditsUsed: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function searchHunterDomainEmails(
  domain: string,
): Promise<HunterDomainEmail[]> {
  const res = await searchHunterDomainWithMeta(domain);
  return res.emails;
}

export async function searchHunterCompanyEmails(
  company: string,
  fetchImpl: typeof fetch = fetch,
): Promise<HunterSearchResult & { domain?: string }> {
  const apiKey = process.env.HUNTER_API_KEY?.trim();
  const cleanCompany = company.trim();
  if (!apiKey || !cleanCompany) {
    return { emails: [], creditsUsed: 0 };
  }

  const url = new URL("https://api.hunter.io/v2/domain-search");
  url.searchParams.set("company", cleanCompany);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("limit", "5");

  try {
    const res = await fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return {
        emails: [],
        creditsUsed: 0,
        httpStatus: res.status,
        error: `Hunter company domain-search failed with HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      data?: {
        domain?: string;
        emails?: Array<{
          value?: string;
          type?: string;
          confidence?: number;
          first_name?: string;
          last_name?: string;
          position?: string;
          phone_number?: string | null;
          verification?: { status?: string };
        }>;
      };
    };

    const rawEmails = json.data?.emails || [];
    const emails = rawEmails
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
          verificationStatus: mapHunterVerification(e.verification?.status),
          firstName: e.first_name || undefined,
          lastName: e.last_name || undefined,
          position: e.position || undefined,
        };
      })
      .sort((a, b) => (a.type === "generic" ? -1 : b.type === "generic" ? 1 : 0));

    return {
      domain: json.data?.domain || undefined,
      emails,
      creditsUsed: emails.length > 0 ? 1 : 0,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      emails: [],
      creditsUsed: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
