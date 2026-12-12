import {
  searchHunterCompanyEmails,
  searchHunterDomainWithMeta,
} from "../integrations/hunter.client";
import {
  isFirecrawlConfigured,
  scrapeUrlsWithFirecrawl,
} from "../integrations/firecrawl.client";
import { isAggregatorHost } from "../integrations/tavily.client";
import { searchOfficialWebsiteCandidates } from "./searchDiscovery.service";
import { extractPublicContactsFromHtml } from "./enrichment.service";
import { safeHttpGet } from "../utils/safeHttp";

export interface MultiProviderContactResult {
  website?: string;
  email?: string;
  phone?: string;
  source?: string;
}

export async function resolveMultiProviderCompanyContact(params: {
  companyName: string;
  locationHint?: string;
  existingWebsite?: string;
}): Promise<MultiProviderContactResult> {
  let domain = params.existingWebsite
    ? params.existingWebsite
        .replace(/^https?:\/\//i, "")
        .split("/")[0]
        .toLowerCase()
    : undefined;

  if (domain && isAggregatorHost(domain)) {
    domain = undefined;
  }

  let foundEmail: string | undefined;
  let foundPhone: string | undefined;
  let source: string | undefined;

  // 1. Hunter.io (domain search if domain known, else company name search)
  try {
    if (domain) {
      const hunterDomain = await searchHunterDomainWithMeta(domain);
      const valid = hunterDomain.emails.find((e) => {
        const dom = e.email.split("@")[1] || "";
        return dom && !isAggregatorHost(dom);
      });
      if (valid) {
        foundEmail = valid.email.toLowerCase();
        source = "hunter";
      }
    }
    if (!foundEmail) {
      const hunterComp = await searchHunterCompanyEmails(params.companyName);
      if (!domain && hunterComp.domain && !isAggregatorHost(hunterComp.domain)) {
        domain = hunterComp.domain.toLowerCase();
      }
      const valid = hunterComp.emails.find((e) => {
        const dom = e.email.split("@")[1] || "";
        return dom && !isAggregatorHost(dom);
      });
      if (valid) {
        foundEmail = valid.email.toLowerCase();
        source = "hunter";
      }
    }
  } catch {
    // Hunter failed or credits exhausted -> automatically fall back to next provider
  }

  // 2. Search Discovery fallback (Exa -> Tavily -> Serper -> Brave)
  if (!domain || !foundEmail) {
    try {
      const discovery = await searchOfficialWebsiteCandidates({
        entityName: params.companyName,
        locationHint: params.locationHint || "",
      });
      if (
        !domain &&
        discovery.picked &&
        discovery.picked.confidence >= 0.6 &&
        !isAggregatorHost(discovery.picked.domain)
      ) {
        domain = discovery.picked.domain.toLowerCase();
      }
      if (!foundEmail) {
        for (const item of discovery.results) {
          const extracted = extractPublicContactsFromHtml(item.content || "");
          const validEmail = extracted.emails.find((e) => {
            const dom = e.split("@")[1] || "";
            return dom && !isAggregatorHost(dom);
          });
          if (validEmail) {
            foundEmail = validEmail.toLowerCase();
            source = discovery.providerUsed || "search_discovery";
            break;
          }
          if (!foundPhone && extracted.phones.length > 0) {
            foundPhone = extracted.phones[0];
            source = discovery.providerUsed || "search_discovery";
          }
        }
      }
    } catch {
      // Search providers failed -> continue to direct HTTP / Firecrawl
    }
  }

  // 3. Direct HTTP + Firecrawl fallback on discovered website
  if (domain && (!foundEmail || !foundPhone)) {
    const urls = [`https://${domain}`, `https://${domain}/contact`];
    for (const rawUrl of urls) {
      try {
        const resp = await safeHttpGet(rawUrl, {
          maxBytes: 1_000_000,
          timeoutMs: 8_000,
        });
        if (resp.status >= 400) continue;
        const html = resp.body.toString("utf8");
        const extracted = extractPublicContactsFromHtml(html);
        if (!foundEmail) {
          const validEmail = extracted.emails.find((e) => {
            const dom = e.split("@")[1] || "";
            return dom && !isAggregatorHost(dom);
          });
          if (validEmail) {
            foundEmail = validEmail.toLowerCase();
            source = source || "official_website";
          }
        }
        if (!foundPhone && extracted.phones.length > 0) {
          foundPhone = extracted.phones[0];
          source = source || "official_website";
        }
        if (foundEmail && foundPhone) break;
      } catch {
        // continue
      }
    }

    if ((!foundEmail || !foundPhone) && isFirecrawlConfigured()) {
      try {
        const fc = await scrapeUrlsWithFirecrawl([`https://${domain}/contact`, `https://${domain}`]);
        for (const page of fc.results) {
          const extracted = extractPublicContactsFromHtml(page.html || page.markdown || "");
          if (!foundEmail) {
            const validEmail = extracted.emails.find((e) => {
              const dom = e.split("@")[1] || "";
              return dom && !isAggregatorHost(dom);
            });
            if (validEmail) {
              foundEmail = validEmail.toLowerCase();
              source = source || "firecrawl";
            }
          }
          if (!foundPhone && extracted.phones.length > 0) {
            foundPhone = extracted.phones[0];
            source = source || "firecrawl";
          }
        }
      } catch {
        // Firecrawl failed or credits exhausted
      }
    }
  }

  return {
    website: domain ? `https://${domain}` : undefined,
    email: foundEmail,
    phone: foundPhone,
    source,
  };
}
