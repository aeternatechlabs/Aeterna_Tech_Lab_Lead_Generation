import { CompaniesHouseCompany } from "../models/CompaniesHouseCompany";
import { redis } from "../config/redis";
import {
  computeCompaniesHouseScore,
  fetchCompaniesHousePage,
  normalizeCompaniesHouseItem,
} from "../integrations/companiesHouse.client";
import { searchHunterCompanyEmails } from "../integrations/hunter.client";
import { isAggregatorHost } from "../integrations/tavily.client";
import { resolveMultiProviderCompanyContact } from "./multiProviderContact.service";
import { scheduleGoogleSheetsSectionSync } from "./googleSheetsSync.service";

const CH_SYNC_OFFSET_KEY = "companies_house:sync_offset";

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value).trim();
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function syncCompaniesHouseLive(params: {
  size?: number;
  startIndex?: number;
  query?: string;
  location?: string;
  companyStatus?: string;
}): Promise<{
  fetched: number;
  added: number;
  updated: number;
  totalHits: number;
  nextStartIndex: number;
}> {
  const size = Math.min(100, Math.max(1, params.size ?? 25));

  let startIndex = params.startIndex;
  if (startIndex === undefined) {
    const rawOffset =
      redis.status === "ready"
        ? await redis.get(CH_SYNC_OFFSET_KEY).catch(() => null)
        : null;
    if (rawOffset !== null && Number.isFinite(Number(rawOffset)) && Number(rawOffset) >= 0) {
      startIndex = Number(rawOffset);
    } else {
      startIndex = await CompaniesHouseCompany.countDocuments({});
    }
  }

  const page = await fetchCompaniesHousePage({
    size,
    startIndex,
    query: params.query,
    location: params.location,
    companyStatus: params.companyStatus || "active",
  });

  let added = 0;
  let updated = 0;
  const now = new Date();

  for (const rawItem of page.items) {
    const normalized = normalizeCompaniesHouseItem(rawItem);
    if (!normalized) continue;

    const existing = await CompaniesHouseCompany.findOne({
      companyNumber: normalized.companyNumber,
    })
      .select("_id website contactEmail contactPhone")
      .lean();

    if (!existing) {
      await CompaniesHouseCompany.create({
        ...normalized,
        lastSyncedAt: now,
      });
      added += 1;
    } else {
      const score = computeCompaniesHouseScore({
        companyStatus: normalized.companyStatus,
        sicCodes: normalized.sicCodes,
        registeredAddress: normalized.registeredAddress,
        website: existing.website || undefined,
        contactEmail: existing.contactEmail || undefined,
        contactPhone: existing.contactPhone || undefined,
      });
      await CompaniesHouseCompany.updateOne(
        { _id: existing._id },
        {
          $set: {
            companyName: normalized.companyName,
            companyStatus: normalized.companyStatus,
            companyType: normalized.companyType,
            dateOfCreation: normalized.dateOfCreation,
            registeredAddress: normalized.registeredAddress,
            locality: normalized.locality,
            region: normalized.region,
            postalCode: normalized.postalCode,
            sicCodes: normalized.sicCodes,
            sourceUrl: normalized.sourceUrl,
            rawPayload: normalized.rawPayload,
            leadScore: score,
            lastSyncedAt: now,
          },
        },
      );
      updated += 1;
    }
  }

  const nextStartIndex =
    page.items.length < size || startIndex + size >= page.hits
      ? 0
      : startIndex + size;

  if (params.startIndex === undefined && redis.status === "ready") {
    await redis
      .set(CH_SYNC_OFFSET_KEY, String(nextStartIndex), "EX", 86_400)
      .catch(() => undefined);
  }

  if (added > 0) {
    void enrichCompaniesHouseBatch(5).catch(() => undefined);
  }
  if (added > 0 || updated > 0) {
    scheduleGoogleSheetsSectionSync("Companies House");
  }

  return {
    fetched: page.items.length,
    added,
    updated,
    totalHits: page.hits,
    nextStartIndex,
  };
}

export async function listCompaniesHouseRecords(params: {
  q?: string;
  location?: string;
  status?: string;
  quickFilter?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(50, Math.max(1, Number(params.pageSize || 15)));
  const filter: Record<string, unknown> = {};

  if (params.q?.trim()) {
    const rx = new RegExp(escapeRegex(params.q.trim()), "i");
    filter.$or = [{ companyName: rx }, { companyNumber: rx }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { region: locRx },
          { locality: locRx },
          { registeredAddress: locRx },
          { postalCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.companyStatus = new RegExp(escapeRegex(params.status.trim()), "i");
  }

  if (params.quickFilter === "ready") {
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { enrichmentOutcome: "completed_with_contacts" },
          { contactEmail: { $nin: [null, ""] } },
          { contactPhone: { $nin: [null, ""] } },
        ],
      },
    ];
  } else if (params.quickFilter === "pending") {
    filter.enrichmentOutcome = "pending";
  } else if (params.quickFilter === "needs_website") {
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { website: null },
          { website: "" },
          { website: { $exists: false } },
        ],
      },
    ];
  }

  const [items, total] = await Promise.all([
    CompaniesHouseCompany.find(filter)
      .select("-rawPayload")
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    CompaniesHouseCompany.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, pageSize, total },
  };
}

export async function enrichCompaniesHouseContacts(id: string) {
  const company = await CompaniesHouseCompany.findById(id).lean();
  if (!company) {
    throw new Error("Companies House record not found.");
  }

  await CompaniesHouseCompany.updateOne(
    { _id: id },
    { $set: { enrichmentOutcome: "in_progress" } },
  );

  let foundEmail = company.contactEmail || undefined;
  let foundPhone = company.contactPhone || undefined;
  let foundWebsite = company.website || undefined;
  let contactSource = company.contactSource || undefined;

  const resolved = await resolveMultiProviderCompanyContact({
    companyName: company.companyName,
    locationHint: company.region || company.locality || "UK",
    existingWebsite: company.website || undefined,
  });

  if (resolved.website) foundWebsite = resolved.website;
  if (resolved.email) {
    const usedElsewhere = await CompaniesHouseCompany.countDocuments({
      _id: { $ne: company._id },
      contactEmail: resolved.email,
    });
    if (usedElsewhere < 2) {
      foundEmail = resolved.email;
      contactSource = resolved.source || "multi_provider";
    }
  }
  if (resolved.phone && !foundPhone) {
    const usedElsewhere = await CompaniesHouseCompany.countDocuments({
      _id: { $ne: company._id },
      contactPhone: resolved.phone,
    });
    if (usedElsewhere < 2) {
      foundPhone = resolved.phone;
      contactSource = contactSource || resolved.source || "multi_provider";
    }
  }

  const website = foundWebsite;
  const hasContacts = Boolean(foundEmail || foundPhone);
  const enrichmentOutcome = hasContacts
    ? "completed_with_contacts"
    : website
    ? "completed_website_only"
    : "completed_no_contacts";

  const leadScore = computeCompaniesHouseScore({
    companyStatus: company.companyStatus,
    sicCodes: company.sicCodes,
    registeredAddress: company.registeredAddress || undefined,
    website: website || undefined,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
  });

  const updated = await CompaniesHouseCompany.findByIdAndUpdate(
    id,
    {
      $set: {
        website: website || undefined,
        websiteVerified: Boolean(website),
        websiteStatus: website ? "website_active" : "no_website_found",
        contactEmail: foundEmail || undefined,
        contactPhone: foundPhone || undefined,
        contactSource,
        enrichmentOutcome,
        leadScore,
        lastEnrichedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  )
    .select("-rawPayload")
    .lean();

  return updated;
}

export async function enrichCompaniesHouseBatch(limit = 10) {
  const cap = Math.min(25, Math.max(1, limit));
  const pending = await CompaniesHouseCompany.find({
    enrichmentOutcome: { $in: ["pending", "completed_no_contacts"] },
  })
    .sort({ createdAt: -1 })
    .limit(cap)
    .select("_id")
    .lean();

  let enriched = 0;
  for (const item of pending) {
    const updated = await enrichCompaniesHouseContacts(String(item._id)).catch(
      () => null,
    );
    if (updated?.contactEmail || updated?.contactPhone) {
      enriched += 1;
    }
  }
  return { processed: pending.length, enriched };
}

export async function updateCompaniesHouseLead(
  id: string,
  payload: { crmStage?: string; notes?: string },
) {
  const update: Record<string, unknown> = {};
  if (typeof payload.crmStage === "string" && payload.crmStage.trim()) {
    update.crmStage = payload.crmStage.trim();
  }
  if (typeof payload.notes === "string") {
    update.notes = payload.notes.trim();
  }
  return CompaniesHouseCompany.findByIdAndUpdate(
    id,
    { $set: update },
    { returnDocument: "after" },
  )
    .select("-rawPayload")
    .lean();
}

export async function exportCompaniesHouseReadyCsv(params: {
  q?: string;
  location?: string;
  status?: string;
}): Promise<string> {
  const filter: Record<string, unknown> = {
    $or: [
      { contactEmail: { $nin: [null, ""] } },
      { contactPhone: { $nin: [null, ""] } },
    ],
  };

  if (params.q?.trim()) {
    const rx = new RegExp(escapeRegex(params.q.trim()), "i");
    filter.$and = [{ $or: [{ companyName: rx }, { companyNumber: rx }] }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { region: locRx },
          { locality: locRx },
          { registeredAddress: locRx },
          { postalCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.companyStatus = new RegExp(escapeRegex(params.status.trim()), "i");
  }

  const rows = await CompaniesHouseCompany.find(filter)
    .select("companyName contactEmail contactPhone website")
    .sort({ createdAt: -1, leadScore: -1 })
    .lean();

  const lines: string[] = ["Name,Contact"];
  for (const row of rows) {
    const contact = [row.contactEmail, row.contactPhone, row.website]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" | ");
    if (!contact) continue;
    lines.push(`${escapeCsvCell(row.companyName)},${escapeCsvCell(contact)}`);
  }
  return lines.join("\n");
}
