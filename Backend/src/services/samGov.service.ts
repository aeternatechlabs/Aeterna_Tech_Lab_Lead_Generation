import { SamGovEntity } from "../models/SamGovEntity";
import { redis } from "../config/redis";
import {
  computeSamGovScore,
  fetchSamGovEntitiesPage,
  normalizeSamGovEntity,
} from "../integrations/samGov.client";
import { isAggregatorHost } from "../integrations/tavily.client";
import { resolveMultiProviderCompanyContact } from "./multiProviderContact.service";
import { scheduleGoogleSheetsSectionSync } from "./googleSheetsSync.service";

const SAM_SYNC_PAGE_KEY = "sam_gov:sync_page";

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

export async function syncSamGovLive(params: {
  pages?: number;
  startPage?: number;
  q?: string;
  state?: string;
}): Promise<{
  fetched: number;
  added: number;
  updated: number;
  totalRecords: number;
  nextPage: number;
}> {
  const pagesToFetch = Math.min(10, Math.max(1, params.pages ?? 3));

  let currentPage = params.startPage;
  if (currentPage === undefined) {
    const rawPage =
      redis.status === "ready"
        ? await redis.get(SAM_SYNC_PAGE_KEY).catch(() => null)
        : null;
    if (rawPage !== null && Number.isFinite(Number(rawPage)) && Number(rawPage) >= 0) {
      currentPage = Number(rawPage);
    } else {
      const existingCount = await SamGovEntity.countDocuments({});
      currentPage = Math.floor(existingCount / 10);
    }
  }

  let fetched = 0;
  let added = 0;
  let updated = 0;
  let totalRecords = 0;
  const now = new Date();

  for (let i = 0; i < pagesToFetch; i += 1) {
    const res = await fetchSamGovEntitiesPage({
      page: currentPage,
      q: params.q,
      state: params.state,
    });
    totalRecords = res.totalRecords;
    fetched += res.entities.length;

    for (const raw of res.entities) {
      const normalized = normalizeSamGovEntity(raw);
      if (!normalized) continue;

      const existing = await SamGovEntity.findOne({ ueiSAM: normalized.ueiSAM })
        .select("_id website contactEmail contactPhone enrichmentOutcome")
        .lean();

      if (!existing) {
        await SamGovEntity.create({
          ...normalized,
          lastSyncedAt: now,
        });
        added += 1;
      } else {
        const website = existing.website || normalized.website;
        const score = computeSamGovScore({
          registrationStatus: normalized.registrationStatus,
          website: website || undefined,
          pocName: normalized.pocName,
          physicalAddress: normalized.physicalAddress,
          contactEmail: existing.contactEmail || undefined,
          contactPhone: existing.contactPhone || undefined,
        });
        await SamGovEntity.updateOne(
          { _id: existing._id },
          {
            $set: {
              cageCode: normalized.cageCode,
              legalBusinessName: normalized.legalBusinessName,
              dbaName: normalized.dbaName,
              registrationStatus: normalized.registrationStatus,
              registrationDate: normalized.registrationDate,
              registrationExpirationDate: normalized.registrationExpirationDate,
              physicalAddress: normalized.physicalAddress,
              city: normalized.city,
              stateOrProvince: normalized.stateOrProvince,
              zipCode: normalized.zipCode,
              countryCode: normalized.countryCode,
              pocName: normalized.pocName,
              pocTitle: normalized.pocTitle,
              website: website || undefined,
              websiteVerified: Boolean(website),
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

    if (res.entities.length < 10) {
      currentPage = 0;
      break;
    }
    currentPage += 1;
  }

  if (params.startPage === undefined && redis.status === "ready") {
    await redis
      .set(SAM_SYNC_PAGE_KEY, String(currentPage), "EX", 86_400)
      .catch(() => undefined);
  }

  if (added > 0) {
    void enrichSamGovBatch(5).catch(() => undefined);
  }
  if (added > 0 || updated > 0) {
    scheduleGoogleSheetsSectionSync("SAM.gov");
  }

  return {
    fetched,
    added,
    updated,
    totalRecords,
    nextPage: currentPage,
  };
}

export async function listSamGovRecords(params: {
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
    filter.$or = [{ legalBusinessName: rx }, { dbaName: rx }, { ueiSAM: rx }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { stateOrProvince: locRx },
          { city: locRx },
          { physicalAddress: locRx },
          { zipCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.registrationStatus = new RegExp(escapeRegex(params.status.trim()), "i");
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
    SamGovEntity.find(filter)
      .select("-rawPayload")
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    SamGovEntity.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, pageSize, total },
  };
}

export async function enrichSamGovContacts(id: string) {
  const entity = await SamGovEntity.findById(id).lean();
  if (!entity) {
    throw new Error("SAM.gov entity not found.");
  }

  await SamGovEntity.updateOne(
    { _id: id },
    { $set: { enrichmentOutcome: "in_progress" } },
  );

  let foundEmail = entity.contactEmail || undefined;
  let foundPhone = entity.contactPhone || undefined;
  let foundWebsite = entity.website || undefined;
  let contactSource = entity.contactSource || undefined;

  const resolved = await resolveMultiProviderCompanyContact({
    companyName: entity.legalBusinessName,
    locationHint: [entity.city, entity.stateOrProvince].filter(Boolean).join(", ") || "USA",
    existingWebsite: entity.website || undefined,
  });

  if (resolved.website) foundWebsite = resolved.website;
  if (resolved.email) {
    const usedElsewhere = await SamGovEntity.countDocuments({
      _id: { $ne: entity._id },
      contactEmail: resolved.email,
    });
    if (usedElsewhere < 2) {
      foundEmail = resolved.email;
      contactSource = resolved.source || "multi_provider";
    }
  }
  if (resolved.phone && !foundPhone) {
    const usedElsewhere = await SamGovEntity.countDocuments({
      _id: { $ne: entity._id },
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

  const leadScore = computeSamGovScore({
    registrationStatus: entity.registrationStatus,
    website: website || undefined,
    pocName: entity.pocName || undefined,
    physicalAddress: entity.physicalAddress || undefined,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
  });

  return SamGovEntity.findByIdAndUpdate(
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
}

export async function enrichSamGovBatch(limit = 10) {
  const cap = Math.min(25, Math.max(1, limit));
  const pending = await SamGovEntity.find({
    enrichmentOutcome: {
      $in: ["pending", "completed_website_only", "completed_no_contacts"],
    },
    contactEmail: { $in: [null, ""] },
  })
    .sort({ createdAt: -1 })
    .limit(cap)
    .select("_id")
    .lean();

  let enriched = 0;
  for (const item of pending) {
    const updated = await enrichSamGovContacts(String(item._id)).catch(
      () => null,
    );
    if (updated?.contactEmail || updated?.contactPhone) {
      enriched += 1;
    }
  }
  return { processed: pending.length, enriched };
}

export async function updateSamGovLead(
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
  return SamGovEntity.findByIdAndUpdate(
    id,
    { $set: update },
    { returnDocument: "after" },
  )
    .select("-rawPayload")
    .lean();
}

export async function exportSamGovReadyCsv(params: {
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
    filter.$and = [{ $or: [{ legalBusinessName: rx }, { dbaName: rx }, { ueiSAM: rx }] }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { stateOrProvince: locRx },
          { city: locRx },
          { physicalAddress: locRx },
          { zipCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.registrationStatus = new RegExp(escapeRegex(params.status.trim()), "i");
  }

  const rows = await SamGovEntity.find(filter)
    .select("legalBusinessName contactEmail contactPhone website")
    .sort({ createdAt: -1, leadScore: -1 })
    .lean();

  const lines: string[] = ["Name,Contact"];
  for (const row of rows) {
    const contact = [row.contactEmail, row.contactPhone, row.website]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" | ");
    if (!contact) continue;
    lines.push(`${escapeCsvCell(row.legalBusinessName)},${escapeCsvCell(contact)}`);
  }
  return lines.join("\n");
}
