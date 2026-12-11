import {
  findHunterPersonEmail,
  searchHunterDomainWithMeta,
  type HunterSearchResult,
} from "../integrations/hunter.client";
import {
  extractWithTavily,
  tavilySearchProvider,
} from "../integrations/tavily.client";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Company } from "../models/Company";
import { Contact } from "../models/Contact";
import { isAggregatorHost } from "../integrations/tavily.client";
import { EnrichmentJob } from "../models/EnrichmentJob";
import type { EntityType } from "../types/organisation.types";
import { normalizeWebsiteDomain } from "./normalization.service";
import {
  extractPublicContactsFromHtml,
  validateExtractedEmail,
} from "./enrichment.service";

export type EmailEnrichmentStatus =
  | "pending"
  | "searching_tavily"
  | "searching_hunter"
  | "email_found"
  | "email_not_found"
  | "failed";

export interface EmailEnrichmentDeps {
  tavilySearch?: (query: string) => Promise<{
    status: string;
    results: Array<{ url: string; snippet: string; title: string }>;
    creditsUsed: number;
    error?: string;
  }>;
  tavilyExtract?: (urls: string[]) => Promise<{
    results: Array<{ url: string; raw_content?: string }>;
    creditsUsed: number;
  }>;
  hunterDomainSearch?: (domain: string) => Promise<HunterSearchResult>;
  hunterPersonFinder?: (params: {
    domain: string;
    firstName: string;
    lastName: string;
  }) => Promise<HunterSearchResult>;
}

export interface EmailEnrichmentOutcome {
  status: EmailEnrichmentStatus;
  source: "tavily" | "hunter" | "none";
  emails: string[];
  creditsUsed: number;
  hunterCreditsUsed: number;
  skippedDuplicate?: boolean;
  error?: string;
}

interface LeadEntitySnapshot {
  _id: unknown;
  name: string;
  website?: string;
  city?: string;
  state?: string;
  category?: string;
  emailEnrichmentStatus?: string;
  contactFirstName?: string;
  contactLastName?: string;
}

async function getLeadModel(entityType: EntityType) {
  if (entityType === "company") return Company;
  if (entityType === "business") return Business;
  return College;
}

async function updateLeadEmailState(
  entityType: EntityType,
  entityId: string,
  patch: {
    emailEnrichmentStatus: EmailEnrichmentStatus;
    emailEnrichmentSource?: "tavily" | "hunter" | "none" | "official_website" | null;
    lastEmailEnrichedAt?: Date;
    lastEnrichmentError?: string;
  },
) {
  const Model = await getLeadModel(entityType);
  await Model.updateOne({ _id: entityId }, { $set: patch });
}

async function persistDiscoveredEmails(params: {
  entityType: EntityType;
  entityId: string;
  source: "tavily" | "hunter";
  sourceUrl: string;
  items: Array<{
    email: string;
    confidence: number;
    verificationStatus: "verified" | "unverified" | "invalid" | "unknown";
    name?: string;
    designation?: string;
    metadata?: Record<string, unknown>;
  }>;
}): Promise<string[]> {
  const saved: string[] = [];
  const now = new Date();

  for (const item of params.items) {
    const cleanEmail = item.email.trim().toLowerCase();
    if (!cleanEmail) continue;
    const emailDomain = cleanEmail.split("@")[1] || "";
    if (emailDomain && isAggregatorHost(emailDomain)) continue;

    const otherEntities =
      typeof Contact.distinct === "function"
        ? await Contact.distinct("entityId", {
            entityType: params.entityType,
            email: cleanEmail,
            entityId: { $ne: params.entityId },
          })
        : [];
    if (otherEntities.length >= 2) continue;

    const existing = await Contact.findOne({
      entityType: params.entityType,
      entityId: params.entityId,
      email: cleanEmail,
    }).lean();

    if (existing) {
      saved.push(cleanEmail);
      continue;
    }

    await Contact.create({
      entityType: params.entityType,
      entityId: params.entityId,
      contactType: item.name ? "professional_public" : "business_email",
      name: item.name || undefined,
      designation: item.designation || undefined,
      email: cleanEmail,
      source: params.source,
      sourceProvider: params.source,
      sourceUrl: params.sourceUrl,
      discoveredAt: now,
      lastCheckedAt: now,
      confidence: item.confidence,
      confidenceLevel:
        item.confidence >= 0.8 ? "high" : item.confidence >= 0.5 ? "medium" : "low",
      enrichmentStatus: item.verificationStatus,
      verificationDetail:
        item.verificationStatus === "verified"
          ? "verified_by_authorized_provider"
          : "syntax_valid",
      providerMetadata: item.metadata || null,
      isPubliclyListed: true,
    }).catch(() => undefined);

    saved.push(cleanEmail);
  }

  return saved;
}

/**
 * Central sequential email enrichment:
 * 1. Tavily Search (+ Tavily Extract on official site if needed)
 * 2. Hunter.io Fallback ONLY if Tavily returns 0 usable emails
 * 3. Mark `email_not_found` if both return 0 usable emails
 */
export async function enrichBusinessEmail(params: {
  entityType: EntityType;
  entityId: string;
  forceRefresh?: boolean;
  allowHunterOnTavilyError?: boolean;
  correlationId?: string;
  deps?: EmailEnrichmentDeps;
}): Promise<EmailEnrichmentOutcome> {
  const { entityType, entityId, forceRefresh = false, correlationId, deps } = params;
  const allowHunterOnTavilyError =
    params.allowHunterOnTavilyError ??
    process.env.EMAIL_FALLBACK_ON_TAVILY_ERROR === "true";

  const Model = await getLeadModel(entityType);
  const lead = (await Model.findById(entityId).lean()) as LeadEntitySnapshot | null;
  if (!lead) {
    return {
      status: "failed",
      source: "none",
      emails: [],
      creditsUsed: 0,
      hunterCreditsUsed: 0,
      error: "Lead not found",
    };
  }

  // Prevent duplicate / repeated enrichment calls unless explicitly refreshed
  if (!forceRefresh) {
    const existingEmails = await Contact.find({
      entityType,
      entityId,
      email: { $exists: true, $nin: ["", null] },
      enrichmentStatus: { $ne: "suppressed" },
    })
      .select("email source")
      .lean();

    if (existingEmails.length > 0) {
      return {
        status: "email_found",
        source:
          existingEmails[0]?.source === "hunter" ? "hunter" : "tavily",
        emails: existingEmails.map((c) => String(c.email)),
        creditsUsed: 0,
        hunterCreditsUsed: 0,
        skippedDuplicate: true,
      };
    }

    if (lead.emailEnrichmentStatus === "email_not_found") {
      return {
        status: "email_not_found",
        source: "none",
        emails: [],
        creditsUsed: 0,
        hunterCreditsUsed: 0,
        skippedDuplicate: true,
      };
    }
  }

  const startedAt = Date.now();
  const domain = lead.website ? normalizeWebsiteDomain(lead.website) || "" : "";
  let totalCreditsUsed = 0;
  let hunterCreditsUsed = 0;

  // -------------------------------------------------------------------------
  // Step 1: Tavily First
  // -------------------------------------------------------------------------
  await updateLeadEmailState(entityType, entityId, {
    emailEnrichmentStatus: "searching_tavily",
  });

  const tavilySearchFn =
    deps?.tavilySearch ||
    ((q: string) => tavilySearchProvider.search(q, { maxResults: 5 }));
  const tavilyExtractFn =
    deps?.tavilyExtract || ((urls: string[]) => extractWithTavily(urls));

  const queryParts = [
    `"${lead.name}"`,
    domain ? `site:${domain} OR "${domain}"` : "",
    lead.city || "",
    lead.state || "",
    lead.category || "",
    "contact email",
  ].filter(Boolean);
  const query = queryParts.join(" ");

  let tavilyErrored = false;
  let tavilyErrorMsg: string | undefined;
  const tavilyEmails: Array<{
    email: string;
    sourceUrl: string;
    confidence: number;
  }> = [];

  try {
    const searchRes = await tavilySearchFn(query);
    totalCreditsUsed += searchRes.creditsUsed || 0;

    const isErrorStatus =
      searchRes.status === "error" ||
      searchRes.status === "rate_limited" ||
      searchRes.status === "quota_exhausted" ||
      searchRes.status === "invalid_key";

    if (isErrorStatus) {
      tavilyErrored = true;
      tavilyErrorMsg = searchRes.error || `Tavily failed (${searchRes.status})`;
    } else {
      const seen = new Set<string>();
      for (const item of searchRes.results) {
        const parsed = extractPublicContactsFromHtml(
          `${item.title} ${item.snippet}`,
        );
        for (const email of parsed.emails) {
          const check = validateExtractedEmail(email, domain || undefined);
          if (check.valid && !seen.has(email)) {
            seen.add(email);
            tavilyEmails.push({
              email,
              sourceUrl: item.url,
              confidence: domain && email.endsWith(`@${domain}`) ? 0.85 : 0.7,
            });
          }
        }
      }

      // If snippets yielded no emails and we have an official domain, run Tavily Extract
      if (tavilyEmails.length === 0 && domain && process.env.TAVILY_API_KEY?.trim()) {
        const origin = /^https?:\/\//i.test(lead.website || "")
          ? new URL(lead.website!).origin
          : `https://${domain}`;
        const extractRes = await tavilyExtractFn([
          origin,
          `${origin}/contact`,
          `${origin}/contact-us`,
        ]);
        totalCreditsUsed += extractRes.creditsUsed || 0;

        for (const page of extractRes.results) {
          if (!page.raw_content) continue;
          const parsed = extractPublicContactsFromHtml(page.raw_content);
          for (const email of parsed.emails) {
            const check = validateExtractedEmail(email, domain);
            if (check.valid && !seen.has(email)) {
              seen.add(email);
              tavilyEmails.push({
                email,
                sourceUrl: page.url,
                confidence: email.endsWith(`@${domain}`) ? 0.85 : 0.7,
              });
            }
          }
        }
      }
    }
  } catch (err) {
    tavilyErrored = true;
    tavilyErrorMsg = err instanceof Error ? err.message : String(err);
  }

  // If Tavily returned >= 1 usable email, save and STOP (do NOT call Hunter)
  if (tavilyEmails.length > 0) {
    const saved = await persistDiscoveredEmails({
      entityType,
      entityId,
      source: "tavily",
      sourceUrl: tavilyEmails[0].sourceUrl,
      items: tavilyEmails.map((e) => ({
        email: e.email,
        confidence: e.confidence,
        verificationStatus: "unverified",
        metadata: { provider: "tavily", query },
      })),
    });

    await updateLeadEmailState(entityType, entityId, {
      emailEnrichmentStatus: "email_found",
      emailEnrichmentSource: "tavily",
      lastEmailEnrichedAt: new Date(),
      lastEnrichmentError: undefined,
    });

    await EnrichmentJob.create({
      entityType,
      entityId,
      provider: "tavily",
      jobType: "contact_enrichment",
      status: "completed",
      outcome: "completed_with_contacts",
      creditsUsed: totalCreditsUsed,
      correlationId,
      durationMs: Date.now() - startedAt,
      startedAt: new Date(startedAt),
      completedAt: new Date(),
    }).catch(() => undefined);

    console.log(
      `[email-enrichment] provider=tavily entity=${entityType}:${entityId} found=${saved.length}`,
    );

    return {
      status: "email_found",
      source: "tavily",
      emails: saved,
      creditsUsed: totalCreditsUsed,
      hunterCreditsUsed: 0,
    };
  }

  // Rule 7: Do not treat a Tavily API error as 0 results unless fallback policy permits
  if (tavilyErrored && !allowHunterOnTavilyError) {
    await updateLeadEmailState(entityType, entityId, {
      emailEnrichmentStatus: "failed",
      lastEmailEnrichedAt: new Date(),
      lastEnrichmentError: tavilyErrorMsg,
    });

    await EnrichmentJob.create({
      entityType,
      entityId,
      provider: "tavily",
      jobType: "contact_enrichment",
      status: "failed",
      outcome: "failed_provider",
      lastError: tavilyErrorMsg,
      creditsUsed: totalCreditsUsed,
      correlationId,
      durationMs: Date.now() - startedAt,
      startedAt: new Date(startedAt),
      completedAt: new Date(),
    }).catch(() => undefined);

    console.warn(
      `[email-enrichment] provider=tavily entity=${entityType}:${entityId} error="${tavilyErrorMsg}"`,
    );

    return {
      status: "failed",
      source: "none",
      emails: [],
      creditsUsed: totalCreditsUsed,
      hunterCreditsUsed: 0,
      error: tavilyErrorMsg,
    };
  }

  // -------------------------------------------------------------------------
  // Step 2: Hunter.io Fallback (ONLY when Tavily found 0 usable emails)
  // -------------------------------------------------------------------------
  const hunterDomainFn =
    deps?.hunterDomainSearch ||
    ((d: string) => searchHunterDomainWithMeta(d));
  const hunterPersonFn =
    deps?.hunterPersonFinder ||
    ((p: { domain: string; firstName: string; lastName: string }) =>
      findHunterPersonEmail(p));

  const hunterConfigured =
    Boolean(deps?.hunterDomainSearch || deps?.hunterPersonFinder) ||
    Boolean(process.env.HUNTER_API_KEY?.trim());

  if (domain && hunterConfigured) {
    await updateLeadEmailState(entityType, entityId, {
      emailEnrichmentStatus: "searching_hunter",
    });

    let hunterRes: HunterSearchResult;
    if (lead.contactFirstName && lead.contactLastName) {
      hunterRes = await hunterPersonFn({
        domain,
        firstName: lead.contactFirstName,
        lastName: lead.contactLastName,
      });
    } else {
      hunterRes = await hunterDomainFn(domain);
    }

    hunterCreditsUsed += hunterRes.creditsUsed || 0;
    totalCreditsUsed += hunterCreditsUsed;

    if (hunterRes.emails.length > 0) {
      const saved = await persistDiscoveredEmails({
        entityType,
        entityId,
        source: "hunter",
        sourceUrl: `https://hunter.io/search/${domain}`,
        items: hunterRes.emails.map((h) => ({
          email: h.email,
          confidence: h.confidence,
          verificationStatus: h.verificationStatus || "unverified",
          name:
            h.firstName && h.lastName
              ? `${h.firstName} ${h.lastName}`
              : undefined,
          designation: h.position,
          metadata: {
            provider: "hunter",
            type: h.type,
            creditsUsed: hunterCreditsUsed,
            verificationStatus: h.verificationStatus || "unknown",
          },
        })),
      });

      await updateLeadEmailState(entityType, entityId, {
        emailEnrichmentStatus: "email_found",
        emailEnrichmentSource: "hunter",
        lastEmailEnrichedAt: new Date(),
        lastEnrichmentError: undefined,
      });

      await EnrichmentJob.create({
        entityType,
        entityId,
        provider: "hunter",
        jobType: "contact_enrichment",
        status: "completed",
        outcome: "completed_with_contacts",
        creditsUsed: hunterCreditsUsed,
        correlationId,
        durationMs: Date.now() - startedAt,
        startedAt: new Date(startedAt),
        completedAt: new Date(),
      }).catch(() => undefined);

      console.log(
        `[email-enrichment] provider=hunter entity=${entityType}:${entityId} found=${saved.length} credits=${hunterCreditsUsed}`,
      );

      return {
        status: "email_found",
        source: "hunter",
        emails: saved,
        creditsUsed: totalCreditsUsed,
        hunterCreditsUsed,
      };
    }
  }

  // -------------------------------------------------------------------------
  // Step 3: Neither provider found an email
  // -------------------------------------------------------------------------
  await updateLeadEmailState(entityType, entityId, {
    emailEnrichmentStatus: "email_not_found",
    emailEnrichmentSource: "none",
    lastEmailEnrichedAt: new Date(),
  });

  await EnrichmentJob.create({
    entityType,
    entityId,
    provider: "tavily_and_hunter",
    jobType: "contact_enrichment",
    status: "completed",
    outcome: "completed_no_contacts",
    creditsUsed: totalCreditsUsed,
    correlationId,
    durationMs: Date.now() - startedAt,
    startedAt: new Date(startedAt),
    completedAt: new Date(),
  }).catch(() => undefined);

  console.log(
    `[email-enrichment] provider=none entity=${entityType}:${entityId} status=email_not_found`,
  );

  return {
    status: "email_not_found",
    source: "none",
    emails: [],
    creditsUsed: totalCreditsUsed,
    hunterCreditsUsed,
  };
}
