import { Contact } from "../models/Contact";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { EnrichmentJob } from "../models/EnrichmentJob";
import { SuppressionEntry } from "../models/SuppressionEntry";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  extractSocialProfilesFromSearchResults,
  extractWithTavily,
  isAggregatorHost,
  type TavilySearchResultItem,
} from "../integrations/tavily.client";
import {
  isFirecrawlConfigured,
  scrapeUrlsWithFirecrawl,
} from "../integrations/firecrawl.client";
import { searchOfficialWebsiteCandidates } from "./searchDiscovery.service";
import { enrichBusinessEmail } from "./emailEnrichment.service";
import {
  normalizeIndianPhone,
  normalizeOrganisationName,
  normalizeWebsiteDomain,
} from "./normalization.service";
import { canSpendCredits } from "./providerBudget.service";
import { isIdentifierSuppressed } from "./verification.service";
import {
  getCacheJson,
  incrementRateWindow,
  setCacheJson,
} from "../utils/redisCache";
import type { EntityType } from "../types/organisation.types";
import { safeHttpGet } from "../utils/safeHttp";

const IGNORED_EMAIL_PREFIXES = [
  "noreply@",
  "no-reply@",
  "donotreply@",
  "example@",
  "sentry@",
  "mailer-daemon@",
  "test@",
  "demo@",
  "sample@",
  "yourname@",
  "yourdomain@",
  "placeholder@",
];

const PLACEHOLDER_EMAIL_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "yourdomain.com",
  "domain.com",
  "company.com",
  "yoursite.com",
  "website.com",
  "email.com",
  "test.com",
  "placeholder.com",
  "localhost",
  "sentry.io",
  "wixpress.com",
  "wix.com",
  "squarespace.com",
  "googleapis.com",
  "w3.org",
  "schema.org",
]);

const KNOWN_TEMPLATE_EMAILS = new Set([
  "jessica@admin.com",
  "john@doe.com",
  "jane@doe.com",
  "admin@admin.com",
  "user@domain.com",
  "name@company.com",
  "info@yourdomain.com",
  "admin@example.com",
  "support@yourdomain.com",
]);

const STRICT_EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function validateExtractedEmail(
  rawEmail: string,
  companyDomain?: string,
): { valid: boolean; reason?: string; domainMatches: boolean } {
  const email = rawEmail.replace(/^[^a-zA-Z0-9]+/, "").trim().toLowerCase();
  if (!email || email.includes("..") || !STRICT_EMAIL_REGEX.test(email)) {
    return { valid: false, reason: "invalid_syntax", domainMatches: false };
  }
  if (
    email.endsWith(".png") ||
    email.endsWith(".jpg") ||
    email.endsWith(".jpeg") ||
    email.endsWith(".svg") ||
    email.endsWith(".webp") ||
    email.endsWith(".css") ||
    email.endsWith(".js")
  ) {
    return { valid: false, reason: "asset_filename", domainMatches: false };
  }
  if (IGNORED_EMAIL_PREFIXES.some((prefix) => email.startsWith(prefix))) {
    return { valid: false, reason: "ignored_prefix", domainMatches: false };
  }
  if (KNOWN_TEMPLATE_EMAILS.has(email)) {
    return { valid: false, reason: "template_email", domainMatches: false };
  }
  const domain = email.split("@")[1] || "";
  const tld = domain.split(".").pop() || "";
  if (!/^[a-z]{2,}$/i.test(tld)) {
    return { valid: false, reason: "invalid_tld", domainMatches: false };
  }
  if (PLACEHOLDER_EMAIL_DOMAINS.has(domain)) {
    return { valid: false, reason: "placeholder_domain", domainMatches: false };
  }
  const cleanCompanyDomain = companyDomain?.replace(/^www\./i, "").toLowerCase();
  const domainMatches = Boolean(
    cleanCompanyDomain &&
      (domain === cleanCompanyDomain || domain.endsWith(`.${cleanCompanyDomain}`)),
  );
  return { valid: true, domainMatches };
}

function evaluateRobotsRules(
  rules: Array<{ allow: boolean; path: string }>,
  targetPath: string,
): boolean {
  const matches = rules.filter((rule) => {
    if (!rule.path) return false;
    const escaped = rule.path
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*");
    const expression = `${escaped.replace(/\\\$$/, "")}${rule.path.endsWith("$") ? "$" : ""}`;
    try { return new RegExp(`^${expression}`).test(targetPath); } catch { return false; }
  }).sort((a, b) => b.path.replace(/[\*$]/g, "").length - a.path.replace(/[\*$]/g, "").length);
  return matches.length === 0 || matches[0].allow;
}

function isPlaceholderPhoneDigits(normalizedPhone: string): boolean {
  const digits = normalizedPhone.replace(/\D/g, "");
  const local10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (/^(\d)\1{9,}$/.test(local10)) return true;
  if (local10 === "1234567890" || local10 === "0123456789") return true;
  return false;
}

export interface ExtractedContactResults {
  emails: string[];
  phones: string[];
  landlines: string[];
}

export function normalizeIndianLandline(raw?: string): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  // 0 + 10 digits (e.g. 02226543210, 08023456789, 01204567890)
  if (digits.length === 11 && digits.startsWith("0") && !/^0[6-9]/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  // 91 + 10-digit STD landline (not starting with 6-9 mobile prefix)
  if (digits.length === 12 && digits.startsWith("91") && /^[1-5]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return undefined;
}

export function extractPublicContactsFromHtml(
  htmlOrText: string,
): ExtractedContactResults {
  // Strip CINs, GSTINs, Udyam numbers, URL-encoded spaces, and 14+ digit reference IDs
  const sanitized = htmlOrText
    .replace(/%20/gi, " ")
    .replace(/\b[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}\b/gi, " ")
    .replace(/\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/gi, " ")
    .replace(/\bUDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}\b/gi, " ")
    .replace(/\b\d{14,}\b/g, " ");

  // Extract explicit mailto:, tel:, and JSON-LD structured values first
  const mailtoMatches = Array.from(
    htmlOrText.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi),
  ).map((m) => m[1]);
  const telMatches = Array.from(
    htmlOrText.matchAll(/tel:([+\d\s().-]{8,20})/gi),
  ).map((m) => m[1]);
  const jsonLdEmails: string[] = [];
  const jsonLdPhones: string[] = [];
  for (const m of htmlOrText.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    const rawJson = m[1];
    for (const em of rawJson.matchAll(/"email"\s*:\s*"([^"]+)"/gi)) {
      jsonLdEmails.push(em[1]);
    }
    for (const ph of rawJson.matchAll(/"telephone"\s*:\s*"([^"]+)"/gi)) {
      jsonLdPhones.push(ph[1]);
    }
  }

  const emailMatches = [
    ...mailtoMatches,
    ...jsonLdEmails,
    ...(sanitized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []),
  ];
  const emails = Array.from(
    new Set(
      emailMatches
        .map((e) => e.replace(/^[^a-zA-Z0-9]+/, "").trim().toLowerCase())
        .filter((e) => validateExtractedEmail(e).valid),
    ),
  ).slice(0, 6);

  const mobileMatches = [
    ...telMatches,
    ...jsonLdPhones,
    ...(sanitized.match(/(?:\+91[\s.-]?|91[\s.-]?)?\b[6-9]\d{4}[\s.-]?\d{5}\b/g) || []),
  ];
  const phones = Array.from(
    new Set(
      mobileMatches
        .map((p) => normalizeIndianPhone(p))
        .filter((p): p is string => typeof p === "string" && !isPlaceholderPhoneDigits(p)),
    ),
  ).slice(0, 5);

  const landlineMatches = [
    ...telMatches,
    ...jsonLdPhones,
    ...(sanitized.match(/(?:\+91[\s.-]?|0)\d{2,4}[\s.-]?\d{6,8}\b/g) || []),
  ];
  const landlines = Array.from(
    new Set(
      landlineMatches
        .map((l) => normalizeIndianLandline(l))
        .filter((l): l is string => typeof l === "string" && !isPlaceholderPhoneDigits(l)),
    ),
  ).slice(0, 4);

  return { emails, phones, landlines };
}

async function isAllowedByRobotsTxt(origin: string, targetUrl = origin): Promise<boolean> {
  const cacheKey = `cache:robots:${origin}`;
  const cached = await getCacheJson<{ allowed?: boolean; rules?: Array<{ allow: boolean; path: string }> }>(cacheKey);
  if (cached !== null) {
    if (cached.allowed !== undefined) return cached.allowed;
    const targetPath = `${new URL(targetUrl).pathname}${new URL(targetUrl).search}`;
    return evaluateRobotsRules(cached.rules || [], targetPath);
  }

  try {
    const res = await safeHttpGet(`${origin}/robots.txt`, {
      maxBytes: 512_000,
      timeoutMs: 3_000,
      allowedOrigin: origin,
    });
    if (res.status === 404 || res.status === 410) {
      await setCacheJson(cacheKey, { allowed: true }, 60 * 60);
      return true;
    }
    if (res.status === 401 || res.status === 403 || res.status < 200 || res.status >= 300) {
      await setCacheJson(cacheKey, { allowed: false }, 5 * 60);
      return false;
    }
    const text = res.body.toString("utf8");
    const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
    let group: { agents: string[]; rules: Array<{ allow: boolean; path: string }> } | undefined;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.split("#", 1)[0].trim();
      if (!line) continue;
      const separator = line.indexOf(":");
      if (separator < 0) continue;
      const field = line.slice(0, separator).trim().toLowerCase();
      const value = line.slice(separator + 1).trim();
      if (field === "user-agent") {
        if (!group || group.rules.length > 0) {
          group = { agents: [], rules: [] };
          groups.push(group);
        }
        group.agents.push(value.toLowerCase());
      } else if ((field === "allow" || field === "disallow") && group && value) {
        group.rules.push({ allow: field === "allow", path: value });
      }
    }
    const matching = groups.filter((item) => item.agents.includes("aeternaresearchbot"));
    const selected = matching.length ? matching : groups.filter((item) => item.agents.includes("*"));
    const rules = selected.flatMap((item) => item.rules);
    await setCacheJson(cacheKey, { rules }, 24 * 60 * 60);
    const target = new URL(targetUrl);
    return evaluateRobotsRules(rules, `${target.pathname}${target.search}`);
  } catch {
    return false;
  }
}

export async function discoverEntityWebsite(
  entityType: EntityType,
  entityId: string,
  forceRefresh = false,
  correlationId?: string,
): Promise<{
  website?: string;
  websiteStatus?: string;
  confidence?: number;
  verified?: boolean;
  creditsUsed: number;
  budgetExhausted?: boolean;
}> {
  const suppressed = await isIdentifierSuppressed({ entityId });
  if (suppressed) return { creditsUsed: 0 };

  let name = "";
  let state = "";
  let city = "";
  let existingWebsite: string | undefined;
  const identifiers: string[] = [];

  if (entityType === "company") {
    const doc = await Company.findById(entityId);
    if (!doc) return { creditsUsed: 0 };
    name = doc.legalName;
    state = doc.state || "India";
    city = doc.city || "";
    existingWebsite = doc.website;
    if (doc.cin) identifiers.push(doc.cin);
    if (doc.llpin) identifiers.push(doc.llpin);
    if (doc.gstin) identifiers.push(doc.gstin);
  } else if (entityType === "business") {
    const doc = await Business.findById(entityId);
    if (!doc) return { creditsUsed: 0 };
    name = doc.businessName;
    state = doc.state || "India";
    city = doc.city || "";
    existingWebsite = doc.website;
    if (doc.udyamNumber) identifiers.push(doc.udyamNumber);
    if (doc.gstin) identifiers.push(doc.gstin);
  } else {
    const doc = await College.findById(entityId);
    if (!doc) return { creditsUsed: 0 };
    name = doc.institutionName;
    state = doc.state || "India";
    city = doc.city || doc.district || "";
    existingWebsite = doc.website;
    if (doc.aisheCode) identifiers.push(doc.aisheCode);
    if (doc.aicteId) identifiers.push(doc.aicteId);
  }

  // Re-discover if forceRefresh requested or if an earlier run saved an aggregator domain
  if (existingWebsite && !forceRefresh) {
    const existingHost = normalizeWebsiteDomain(existingWebsite) || "";
    if (!isAggregatorHost(existingHost)) {
      return { website: existingWebsite, creditsUsed: 0 };
    }
  }

  const startedAt = Date.now();
  const locationHint = city || state;
  const cacheKey = `cache:website:${normalizeOrganisationName(name)}:${locationHint.toLowerCase()}`;

  if (!forceRefresh) {
    const cached = await getCacheJson<{
      website?: string;
      websiteStatus?: string;
      confidence?: number;
      verified?: boolean;
      evidence?: string;
    }>(cacheKey);
    if (cached && cached.websiteStatus) {
      const updateSet = {
        ...(cached.website ? { website: cached.website } : {}),
        websiteStatus: cached.websiteStatus,
        websiteVerified: Boolean(cached.verified),
        websiteConfidence: cached.confidence,
        websiteVerificationEvidence: cached.evidence,
      };
      if (entityType === "company") {
        await Company.updateOne({ _id: entityId }, { $set: updateSet });
      } else if (entityType === "business") {
        await Business.updateOne({ _id: entityId }, { $set: updateSet });
      } else {
        await College.updateOne({ _id: entityId }, { $set: updateSet });
      }
      return {
        website: cached.website,
        websiteStatus: cached.websiteStatus,
        confidence: cached.confidence,
        verified: cached.verified,
        creditsUsed: 0,
      };
    }
  }

  const hasAltProvider = Boolean(
    process.env.EXA_API_KEY?.trim() ||
      process.env.BRAVE_API_KEY?.trim() ||
      process.env.SERPER_API_KEY?.trim(),
  );
  const tavilyBudget = await canSpendCredits(1);
  if (!hasAltProvider && !tavilyBudget.allowed) {
    return { creditsUsed: 0, budgetExhausted: true };
  }

  const jobLog = await EnrichmentJob.create({
    entityType,
    entityId,
    provider: hasAltProvider ? "multi_provider" : "tavily",
    jobType: "website_discovery",
    status: "running",
    attempts: 1,
    correlationId,
    startedAt: new Date(startedAt),
  });

  try {
    let totalCredits = 0;
    const searchResult = await searchOfficialWebsiteCandidates({
      entityName: name,
      locationHint,
      identifiers,
    });
    totalCredits += searchResult.totalCreditsUsed;
    const allResults = searchResult.results;
    const picked = searchResult.picked;
    const providerUsed = searchResult.providerUsed;

    if (providerUsed) {
      jobLog.provider = providerUsed;
    }

    const searchLatencyMs = searchResult.durationMs;
    const websiteUrl = picked && picked.confidence >= 0.6 ? picked.origin : undefined;
    const websiteVerified = Boolean(websiteUrl && picked?.verified);
    const socialProfiles = !websiteUrl
      ? extractSocialProfilesFromSearchResults(allResults, name)
      : [];
    const statusUpdate = websiteUrl
      ? "website_found"
      : socialProfiles.length > 0
      ? "social_only"
      : "no_website_found";

    const updateSet = {
      website: websiteUrl,
      websiteStatus: statusUpdate,
      websiteVerified,
      websiteConfidence: picked?.confidence,
      websiteVerificationEvidence:
        picked?.evidence ||
        (socialProfiles.length > 0
          ? `Social/directory profile found: ${socialProfiles[0]}`
          : undefined),
      ...(websiteUrl ? {} : { verificationStatus: "unverified" }),
    };

    if (entityType === "company") {
      await Company.updateOne({ _id: entityId }, { $set: updateSet });
    } else if (entityType === "business") {
      await Business.updateOne({ _id: entityId }, { $set: updateSet });
    } else {
      await College.updateOne({ _id: entityId }, { $set: updateSet });
    }

    // For no-website / social-only prospects, extract any public contact clues from search snippets (0 extra credits)
    let snippetContactsAdded = 0;
    if (!websiteUrl && allResults.length > 0) {
      for (const item of allResults.slice(0, 5)) {
        const snippetText = `${item.title || ""} ${item.content || ""}`;
        const parsedSnippet = extractPublicContactsFromHtml(snippetText);
        if (
          parsedSnippet.emails.length > 0 ||
          parsedSnippet.phones.length > 0 ||
          parsedSnippet.landlines.length > 0
        ) {
          snippetContactsAdded += await saveExtractedContacts({
            entityType,
            entityId,
            domain: "",
            source: "public_listing_snippet",
            sourceUrl: item.url,
            extracted: parsedSnippet,
          });
        }
      }
    }

    await setCacheJson(
      cacheKey,
      {
        website: websiteUrl,
        websiteStatus: statusUpdate,
        confidence: picked?.confidence,
        verified: websiteVerified,
        evidence: updateSet.websiteVerificationEvidence,
      },
      websiteUrl
        ? ENRICHMENT_CONFIG.websiteCacheSuccessTtlSec
        : ENRICHMENT_CONFIG.websiteCacheMissTtlSec,
    );

    jobLog.status = "completed";
    jobLog.outcome = websiteUrl
      ? "completed_website_only"
      : snippetContactsAdded > 0
      ? "completed_with_contacts"
      : "completed_no_contacts";
    jobLog.creditsUsed = totalCredits;
    jobLog.durationMs = Date.now() - startedAt;
    jobLog.metrics = {
      searchLatencyMs,
      cacheHit: false,
      snippetContactsAdded,
    };
    jobLog.completedAt = new Date();
    await jobLog.save();

    return {
      website: websiteUrl,
      websiteStatus: statusUpdate,
      confidence: picked?.confidence,
      verified: websiteVerified,
      creditsUsed: totalCredits,
    };
  } catch (error) {
    jobLog.status = "failed";
    jobLog.outcome = "failed_provider";
    jobLog.durationMs = Date.now() - startedAt;
    jobLog.lastError =
      error instanceof Error ? error.message : "Website discovery failed";
    await jobLog.save();
    throw error;
  }
}

function discoverContactPageLinks(html: string, origin: string): string[] {
  const discovered: string[] = [];
  const hrefRegex = /href\s*=\s*["']([^"'#]+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (!rawHref || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, origin);
      if (resolved.origin !== origin) continue;
      if (/\.(pdf|png|jpg|jpeg|svg|webp|css|js)$/i.test(resolved.pathname)) continue;
      if (/contact|reach|about|support|connect/i.test(resolved.pathname)) {
        const clean = `${resolved.origin}${resolved.pathname}`.replace(/\/+$/, "");
        if (!discovered.includes(clean)) discovered.push(clean);
      }
    } catch {
      continue;
    }
  }
  return discovered.slice(0, ENRICHMENT_CONFIG.maxContactPages);
}

async function fetchSafeHtml(url: string): Promise<{ url: string; html: string } | null> {
  try {
  const origin = new URL(url).origin;
  if (!(await isAllowedByRobotsTxt(origin, url))) return null;
  const res = await safeHttpGet(url, {
    maxBytes: ENRICHMENT_CONFIG.maxHttpResponseBytes,
    timeoutMs: 7_000,
    allowedOrigin: origin,
  });
  if (res.status < 200 || res.status >= 300) return null;
  const contentType = String(res.headers["content-type"] || "");
  if (contentType && !/text\/html|text\/plain|application\/xhtml/i.test(contentType)) {
    return null;
  }
  const contentLength = Number(res.headers["content-length"] || 0);
  if (contentLength > ENRICHMENT_CONFIG.maxHttpResponseBytes) {
    return null;
  }
  return {
    url: res.url,
    html: res.body.toString("utf8"),
  };
  } catch {
    return null;
  }
}

async function getSuppressedValueSet(
  entityId: string,
  emails: string[],
  phones: string[],
): Promise<Set<string>> {
  const checks: Array<{ identifierType: string; identifierValue: string }> = [
    { identifierType: "entity", identifierValue: entityId.trim().toLowerCase() },
  ];
  for (const e of emails) {
    const clean = e.trim().toLowerCase();
    checks.push({ identifierType: "email", identifierValue: clean });
    const dom = clean.split("@")[1];
    if (dom) checks.push({ identifierType: "domain", identifierValue: dom });
  }
  for (const p of phones) {
    checks.push({ identifierType: "phone", identifierValue: p.trim().toLowerCase() });
  }
  const hits = await SuppressionEntry.find({ $or: checks })
    .select("identifierType identifierValue")
    .lean();
  const suppressed = new Set<string>();
  for (const h of hits) {
    suppressed.add(`${h.identifierType}:${String(h.identifierValue).toLowerCase()}`);
  }
  return suppressed;
}

async function saveExtractedContacts(params: {
  entityType: EntityType;
  entityId: string;
  domain: string;
  source: string;
  sourceUrl: string;
  extracted: ExtractedContactResults;
}): Promise<number> {
  let added = 0;
  const now = new Date();
  const allPhones = [...params.extracted.phones, ...params.extracted.landlines];
  const suppressed = await getSuppressedValueSet(
    params.entityId,
    params.extracted.emails,
    allPhones,
  );
  if (suppressed.has(`entity:${params.entityId.trim().toLowerCase()}`)) {
    return 0;
  }

  if (params.sourceUrl) {
    try {
      const sourceHost = new URL(params.sourceUrl).hostname.toLowerCase();
      if (isAggregatorHost(sourceHost)) {
        return 0;
      }
    } catch {
      // ignore invalid sourceUrl
    }
  }

  const emailBulkOps: any[] = [];
  for (const email of params.extracted.emails) {
    const validation = validateExtractedEmail(email, params.domain);
    if (!validation.valid) continue;
    const dom = email.split("@")[1] || "";
    if (isAggregatorHost(dom)) continue;
    if (
      suppressed.has(`email:${email.toLowerCase()}`) ||
      suppressed.has(`domain:${dom.toLowerCase()}`)
    ) {
      continue;
    }
    const otherEntities =
      typeof Contact.distinct === "function"
        ? await Contact.distinct("entityId", {
            entityType: params.entityType,
            email: email.toLowerCase(),
            entityId: { $ne: params.entityId },
          })
        : [];
    if (otherEntities.length >= 2) {
      continue;
    }
    const confidence = validation.domainMatches ? 0.85 : 0.55;
    emailBulkOps.push({
      updateOne: {
        filter: { email, entityType: params.entityType, entityId: params.entityId },
        update: {
          $setOnInsert: {
            entityType: params.entityType,
            entityId: params.entityId,
            contactType: "business_email",
            email,
            source: params.source,
            sourceUrl: params.sourceUrl,
            discoveredAt: now,
            confidence,
            confidenceLevel: validation.domainMatches ? "high" : "medium",
            enrichmentStatus: "unverified",
            isPubliclyListed: true,
          },
          $set: { lastCheckedAt: now },
        },
        upsert: true,
      },
    });
  }

  if (emailBulkOps.length > 0) {
    const bulkRes = await Contact.bulkWrite(emailBulkOps, { ordered: false });
    added += bulkRes.upsertedCount || 0;
  }

  for (const phone of params.extracted.phones) {
    if (await isIdentifierSuppressed({ phone, entityId: params.entityId })) {
      continue;
    }
    const otherEntities =
      typeof Contact.distinct === "function"
        ? await Contact.distinct("entityId", {
            entityType: params.entityType,
            phone,
            entityId: { $ne: params.entityId },
          })
        : [];
    if (otherEntities.length >= 2) {
      continue;
    }
    const exists = await Contact.findOne({
      phone,
      entityType: params.entityType,
      entityId: params.entityId,
    }).select("_id");
    if (!exists) {
      await Contact.create({
        entityType: params.entityType,
        entityId: params.entityId,
        contactType: "business_phone",
        phone,
        source: params.source,
        sourceUrl: params.sourceUrl,
        discoveredAt: now,
        lastCheckedAt: now,
        confidence: 0.75,
        confidenceLevel: "medium",
        enrichmentStatus: "unverified",
        isPubliclyListed: true,
      });
      added += 1;
    }
  }

  for (const landline of params.extracted.landlines) {
    if (
      await isIdentifierSuppressed({
        phone: landline,
        entityId: params.entityId,
      })
    ) {
      continue;
    }
    const otherEntities =
      typeof Contact.distinct === "function"
        ? await Contact.distinct("entityId", {
            entityType: params.entityType,
            phone: landline,
            entityId: { $ne: params.entityId },
          })
        : [];
    if (otherEntities.length >= 2) {
      continue;
    }
    const exists = await Contact.findOne({
      phone: landline,
      entityType: params.entityType,
      entityId: params.entityId,
    }).select("_id");
    if (!exists) {
      await Contact.create({
        entityType: params.entityType,
        entityId: params.entityId,
        contactType: "landline",
        phone: landline,
        source: params.source,
        sourceUrl: params.sourceUrl,
        discoveredAt: now,
        lastCheckedAt: now,
        confidence: 0.7,
        confidenceLevel: "medium",
        enrichmentStatus: "unverified",
        isPubliclyListed: true,
      });
      added += 1;
    }
  }

  return added;
}

export async function enrichEntityPublicContacts(
  entityType: EntityType,
  entityId: string,
  forceRefresh = false,
  correlationId?: string,
): Promise<{ contactsAdded: number; outcome: string }> {
  let website: string | undefined;

  if (entityType === "company") {
    website = (await Company.findById(entityId).select("website"))?.website;
  } else if (entityType === "business") {
    website = (await Business.findById(entityId).select("website"))?.website;
  } else {
    website = (await College.findById(entityId).select("website"))?.website;
  }

  if (!website) {
    return { contactsAdded: 0, outcome: "completed_no_contacts" };
  }

  const domain = normalizeWebsiteDomain(website) || "";
  if (isAggregatorHost(domain)) {
    return { contactsAdded: 0, outcome: "requires_manual_review" };
  }

  if (domain && (await isIdentifierSuppressed({ domain, entityId }))) {
    return { contactsAdded: 0, outcome: "completed_no_contacts" };
  }

  if (!forceRefresh) {
    const existingValidContact = await Contact.exists({
      entityType,
      entityId,
      enrichmentStatus: { $in: ["verified", "unverified"] },
    });
    if (existingValidContact) {
      return { contactsAdded: 0, outcome: "completed_with_contacts" };
    }
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(
      /^https?:\/\//i.test(website) ? website : `https://${website}`,
    ).origin;
  } catch {
    return { contactsAdded: 0, outcome: "failed_extraction" };
  }

  const startedAt = Date.now();
  const jobLog = await EnrichmentJob.create({
    entityType,
    entityId,
    provider: "direct_http_and_tavily",
    jobType: "contact_enrichment",
    status: "running",
    attempts: 1,
    correlationId,
    startedAt: new Date(startedAt),
  });

  const maxPages = Math.max(1, ENRICHMENT_CONFIG.maxContactPages);
  const baseUrls = [
    parsedOrigin,
    `${parsedOrigin}/contact`,
    `${parsedOrigin}/contact-us`,
    `${parsedOrigin}/about`,
    `${parsedOrigin}/about-us`,
  ].slice(0, maxPages);

  let contactsAdded = 0;
  let creditsUsed = 0;
  let httpLatencyMs = 0;
  let extractLatencyMs = 0;
  let pagesChecked = 0;

  try {
    // 1. Fast concurrent direct HTTP extraction first (respecting cached robots.txt)
    const allowed = await isAllowedByRobotsTxt(parsedOrigin);
    const discoveredLinks = new Set<string>(baseUrls);

    if (allowed) {
      const httpStart = Date.now();
      const responses = await Promise.allSettled(
        baseUrls.map((url) => fetchSafeHtml(url)),
      );

      for (const r of responses) {
        if (r.status !== "fulfilled" || !r.value) continue;
        pagesChecked += 1;
        if (r.value.url === parsedOrigin) {
          for (const link of discoverContactPageLinks(r.value.html, parsedOrigin)) {
            if (discoveredLinks.size < maxPages + 2) discoveredLinks.add(link);
          }
        }
        const parsed = extractPublicContactsFromHtml(r.value.html);
        contactsAdded += await saveExtractedContacts({
          entityType,
          entityId,
          domain,
          source: "official_website",
          sourceUrl: r.value.url,
          extracted: parsed,
        });
      }

      // Fetch any newly discovered contact links if still no contacts
      if (contactsAdded === 0) {
        const extraUrls = Array.from(discoveredLinks)
          .filter((u) => !baseUrls.includes(u))
          .slice(0, Math.max(1, maxPages - baseUrls.length + 2));

        if (extraUrls.length > 0) {
          const extraResponses = await Promise.allSettled(
            extraUrls.map((url) => fetchSafeHtml(url)),
          );
          for (const r of extraResponses) {
            if (r.status !== "fulfilled" || !r.value) continue;
            pagesChecked += 1;
            const parsed = extractPublicContactsFromHtml(r.value.html);
            contactsAdded += await saveExtractedContacts({
              entityType,
              entityId,
              domain,
              source: "official_website",
              sourceUrl: r.value.url,
              extracted: parsed,
            });
          }
        }
      }
      httpLatencyMs = Date.now() - httpStart;
    }

    // 2. Firecrawl fallback if direct HTTP found nothing and FIRECRAWL_API_KEY is configured
    if (contactsAdded === 0 && isFirecrawlConfigured()) {
      const fcStart = Date.now();
      const fcPages = await scrapeUrlsWithFirecrawl(
        Array.from(discoveredLinks).slice(0, maxPages),
      );
      extractLatencyMs += Date.now() - fcStart;
      creditsUsed += fcPages.creditsUsed;

      for (const page of fcPages.results) {
        const content = page.html || page.markdown || "";
        if (!content) continue;
        pagesChecked += 1;
        const parsed = extractPublicContactsFromHtml(content);
        contactsAdded += await saveExtractedContacts({
          entityType,
          entityId,
          domain,
          source: "firecrawl",
          sourceUrl: page.url,
          extracted: parsed,
        });
      }
    }

    // 3. Sequential Email Enrichment: Tavily first -> Hunter.io fallback ONLY if Tavily finds no email
    const hasEmail = await Contact.exists({
      entityType,
      entityId,
      email: { $exists: true, $nin: ["", null] },
    });
    if (!hasEmail) {
      const emailResult = await enrichBusinessEmail({
        entityType,
        entityId,
        forceRefresh,
        correlationId,
      });
      creditsUsed += emailResult.creditsUsed;
      if (emailResult.emails.length > 0) {
        contactsAdded += emailResult.emails.length;
      }
    }

    const totalExistingContacts = await Contact.exists({
      entityType,
      entityId,
      enrichmentStatus: { $ne: "suppressed" },
    });

    const outcome =
      contactsAdded > 0 || totalExistingContacts
        ? "completed_with_contacts"
        : "completed_website_only";

    jobLog.status = "completed";
    jobLog.outcome = outcome;
    jobLog.creditsUsed = creditsUsed;
    jobLog.durationMs = Date.now() - startedAt;
    jobLog.metrics = { httpLatencyMs, extractLatencyMs, pagesChecked };
    jobLog.completedAt = new Date();
    await jobLog.save();

    return { contactsAdded, outcome };
  } catch (error) {
    jobLog.status = "failed";
    jobLog.outcome = "failed_extraction";
    jobLog.durationMs = Date.now() - startedAt;
    jobLog.lastError =
      error instanceof Error ? error.message : "Contact enrichment failed";
    await jobLog.save();
    throw error;
  }
}
