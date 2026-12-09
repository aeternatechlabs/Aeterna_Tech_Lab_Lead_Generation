import dns from "node:dns/promises";
import { Contact } from "../models/Contact";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { SuppressionEntry } from "../models/SuppressionEntry";
import { getCacheJson, setCacheJson } from "../utils/redisCache";
import {
  computeDigitalOpportunityScore,
  computeLeadScore,
} from "./scoring.service";
import type { EntityType } from "../types/organisation.types";

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "guerrillamail.com",
  "yopmail.com",
  "10minutemail.com",
]);

export async function verifyEmailDomainMx(domain: string): Promise<boolean> {
  const cleanDomain = domain.trim().toLowerCase();
  if (!cleanDomain || DISPOSABLE_DOMAINS.has(cleanDomain)) {
    return false;
  }

  const cacheKey = `cache:mx:${cleanDomain}`;
  const cached = await getCacheJson<{ valid: boolean }>(cacheKey);
  if (cached !== null) {
    return cached.valid;
  }

  try {
    const records = await dns.resolveMx(cleanDomain);
    const valid = Array.isArray(records) && records.length > 0;
    await setCacheJson(cacheKey, { valid }, 24 * 60 * 60);
    return valid;
  } catch {
    await setCacheJson(cacheKey, { valid: false }, 6 * 60 * 60);
    return false;
  }
}

export async function isIdentifierSuppressed(params: {
  email?: string;
  phone?: string;
  domain?: string;
  entityId?: string;
}): Promise<boolean> {
  const checks: Array<{ identifierType: string; identifierValue: string }> = [];
  if (params.email) {
    const cleanEmail = params.email.trim().toLowerCase();
    checks.push({ identifierType: "email", identifierValue: cleanEmail });
    const domain = cleanEmail.split("@")[1];
    if (domain) {
      checks.push({ identifierType: "domain", identifierValue: domain });
    }
  }
  if (params.phone) {
    checks.push({
      identifierType: "phone",
      identifierValue: params.phone.trim().toLowerCase(),
    });
  }
  if (params.domain) {
    checks.push({
      identifierType: "domain",
      identifierValue: params.domain.trim().toLowerCase(),
    });
  }
  if (params.entityId) {
    checks.push({
      identifierType: "entity",
      identifierValue: params.entityId.trim().toLowerCase(),
    });
  }

  if (checks.length === 0) return false;
  const hit = await SuppressionEntry.findOne({ $or: checks }).select("_id").lean();
  return Boolean(hit);
}

export async function verifyAndScoreEntity(
  entityType: EntityType,
  entityId: string,
): Promise<{ verifiedContacts: number; leadScore: number }> {
  const contacts = await Contact.find({ entityType, entityId });
  let verifiedCount = 0;
  let unverifiedEmailCount = 0;
  let phoneCount = 0;

  const now = new Date();
  for (const contact of contacts) {
    contact.lastCheckedAt = now;
    const suppressed = await isIdentifierSuppressed({
      email: contact.email,
      phone: contact.phone,
      entityId,
    });

    if (suppressed) {
      contact.enrichmentStatus = "suppressed";
      contact.rejectionReason = "suppressed";
      contact.lastVerifiedAt = now;
      await contact.save();
      continue;
    }

    if (contact.phone && !contact.email) {
      phoneCount += 1;
      // Webpage-extracted phone numbers must not be marked verified automatically
      if (contact.enrichmentStatus === "verified" && contact.verificationMethod === "none") {
        contact.enrichmentStatus = "unverified";
      }
      contact.verificationDetail = "phone_format_valid";
      contact.lastCheckedAt = now;
      await contact.save();
      continue;
    }

    if (contact.phone) phoneCount += 1;

    if (contact.email) {
      const domain = contact.email.split("@")[1] || "";
      const mxValid = await verifyEmailDomainMx(domain);
      contact.verificationMethod = "mx_check";
      contact.lastVerifiedAt = now;
      contact.lastCheckedAt = now;
      contact.enrichmentStatus = mxValid ? "verified" : "invalid";
      contact.verificationDetail = mxValid ? "mx_valid" : "invalid";
      contact.rejectionReason = mxValid ? undefined : "mx_lookup_failed";
      if (mxValid) verifiedCount += 1;
      else unverifiedEmailCount += 1;
      await contact.save();
    }
  }

  if (entityType === "company") {
    const doc = await Company.findById(entityId);
    if (!doc) return { verifiedContacts: verifiedCount, leadScore: 0 };

    const { leadScore, scoreBreakdown } = computeLeadScore({
      source: doc.source,
      incorporationDate: doc.incorporationDate,
      lastVerifiedAt: now,
      hasAddress: Boolean(doc.registeredAddress),
      hasStateAndCity: Boolean(doc.state),
      hasIdentifier: Boolean(doc.cin || doc.llpin || doc.gstin),
      hasWebsite: Boolean(doc.website),
      websiteVerified: Boolean(doc.websiteVerified),
      verifiedEmailCount: verifiedCount,
      unverifiedEmailCount,
      phoneCount,
      isActiveBusiness:
        !doc.companyStatus ||
        doc.companyStatus.toLowerCase().includes("active"),
    });

    doc.leadScore = leadScore;
    doc.set("scoreBreakdown", scoreBreakdown);
    const opp = computeDigitalOpportunityScore({
      websiteStatus: doc.websiteStatus,
      websiteVerified: Boolean(doc.websiteVerified),
      hasEmail: verifiedCount > 0 || unverifiedEmailCount > 0,
      hasPhone: phoneCount > 0,
      isActiveBusiness:
        !doc.companyStatus ||
        doc.companyStatus.toLowerCase().includes("active"),
    });
    doc.digitalOpportunityScore = opp.score;
    doc.set("digitalOpportunityReasons", opp.reasons);
    doc.lastVerifiedAt = now;
    if (verifiedCount > 0 || Boolean(doc.websiteVerified)) {
      doc.verificationStatus = "verified";
    }
    if (doc.crmStage === "new" && (verifiedCount > 0 || phoneCount > 0 || doc.website)) {
      doc.crmStage = "enriched";
    }
    await doc.save();
    return { verifiedContacts: verifiedCount, leadScore };
  }

  if (entityType === "business") {
    const doc = await Business.findById(entityId);
    if (!doc) return { verifiedContacts: verifiedCount, leadScore: 0 };

    const { leadScore, scoreBreakdown } = computeLeadScore({
      source: doc.source,
      lastVerifiedAt: now,
      hasAddress: Boolean(doc.address),
      hasStateAndCity: Boolean(doc.state || doc.city),
      hasIdentifier: Boolean(doc.gstin || doc.udyamNumber),
      hasWebsite: Boolean(doc.website),
      websiteVerified: Boolean(doc.websiteVerified),
      verifiedEmailCount: verifiedCount,
      unverifiedEmailCount,
      phoneCount,
      isActiveBusiness: true,
    });

    doc.leadScore = leadScore;
    doc.set("scoreBreakdown", scoreBreakdown);
    const opp = computeDigitalOpportunityScore({
      websiteStatus: doc.websiteStatus,
      websiteVerified: Boolean(doc.websiteVerified),
      hasEmail: verifiedCount > 0 || unverifiedEmailCount > 0,
      hasPhone: phoneCount > 0,
      isActiveBusiness:
        !doc.companyStatus ||
        doc.companyStatus.toLowerCase().includes("active"),
    });
    doc.digitalOpportunityScore = opp.score;
    doc.set("digitalOpportunityReasons", opp.reasons);
    doc.lastVerifiedAt = now;
    if (verifiedCount > 0 || Boolean(doc.websiteVerified)) {
      doc.verificationStatus = "verified";
    }
    if (doc.crmStage === "new" && (verifiedCount > 0 || phoneCount > 0 || doc.website)) {
      doc.crmStage = "enriched";
    }
    await doc.save();
    return { verifiedContacts: verifiedCount, leadScore };
  }

  const doc = await College.findById(entityId);
  if (!doc) return { verifiedContacts: verifiedCount, leadScore: 0 };

  const { leadScore, scoreBreakdown } = computeLeadScore({
    source: doc.source,
    lastVerifiedAt: now,
    hasAddress: Boolean(doc.address),
    hasStateAndCity: Boolean(doc.state || doc.district),
    hasIdentifier: Boolean(doc.aisheCode || doc.aicteId),
    hasWebsite: Boolean(doc.website),
    websiteVerified: Boolean(doc.websiteVerified),
    verifiedEmailCount: verifiedCount,
    unverifiedEmailCount,
    phoneCount,
    isActiveBusiness: true,
  });

  doc.leadScore = leadScore;
  doc.set("scoreBreakdown", scoreBreakdown);
  doc.lastVerifiedAt = now;
  if (verifiedCount > 0 || Boolean(doc.websiteVerified)) {
    doc.verificationStatus = "verified";
  }
  if (doc.crmStage === "new" && (verifiedCount > 0 || phoneCount > 0 || doc.website)) {
    doc.crmStage = "enriched";
  }
  await doc.save();
  return { verifiedContacts: verifiedCount, leadScore };
}
