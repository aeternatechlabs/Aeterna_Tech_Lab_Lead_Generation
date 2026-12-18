import { ColoradoSosEntity } from "../models/ColoradoSosEntity";
import { redis } from "../config/redis";
import {
  computeColoradoSosScore,
  fetchColoradoSosPage,
  normalizeColoradoSosEntity,
} from "../integrations/coloradoSos.client";
import { resolveMultiProviderCompanyContact } from "./multiProviderContact.service";
import { scheduleGoogleSheetsSectionSync } from "./googleSheetsSync.service";

const CO_SYNC_OFFSET_KEY = "colorado_sos:sync_offset";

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

export async function syncColoradoSosLive(params: {
  limit?: number;
  offset?: number;
  q?: string;
  city?: string;
}): Promise<{
  fetched: number;
  added: number;
  updated: number;
  nextOffset: number;
}> {
  const limit = Math.min(200, Math.max(1, params.limit ?? 100));

  let offset = params.offset;
  if (offset === undefined) {
    const rawOffset =
      redis.status === "ready"
        ? await redis.get(CO_SYNC_OFFSET_KEY).catch(() => null)
        : null;
    if (
      rawOffset !== null &&
      Number.isFinite(Number(rawOffset)) &&
      Number(rawOffset) >= 0
    ) {
      offset = Number(rawOffset);
    } else {
      offset = await ColoradoSosEntity.countDocuments({});
    }
  }

  const page = await fetchColoradoSosPage({
    limit,
    offset,
    q: params.q,
    city: params.city,
  });

  let added = 0;
  let updated = 0;
  const now = new Date();

  for (const raw of page.entities) {
    const normalized = normalizeColoradoSosEntity(raw);
    if (!normalized) continue;

    const existing = await ColoradoSosEntity.findOne({
      entityId: normalized.entityId,
    })
      .select("_id website contactEmail contactPhone")
      .lean();

    if (!existing) {
      await ColoradoSosEntity.create({
        ...normalized,
        lastSyncedAt: now,
      });
      added += 1;
    } else {
      const score = computeColoradoSosScore({
        entityStatus: normalized.entityStatus,
        principalAddress: normalized.principalAddress,
        agentName: normalized.agentName,
        website: existing.website || undefined,
        contactEmail: existing.contactEmail || undefined,
        contactPhone: existing.contactPhone || undefined,
      });
      await ColoradoSosEntity.updateOne(
        { _id: existing._id },
        {
          $set: {
            entityName: normalized.entityName,
            entityStatus: normalized.entityStatus,
            entityType: normalized.entityType,
            entityFormDate: normalized.entityFormDate,
            principalAddress: normalized.principalAddress,
            city: normalized.city,
            state: normalized.state,
            zipCode: normalized.zipCode,
            country: normalized.country,
            agentName: normalized.agentName,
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

  const nextOffset = page.entities.length < limit ? 0 : offset + limit;
  if (params.offset === undefined && redis.status === "ready") {
    await redis
      .set(CO_SYNC_OFFSET_KEY, String(nextOffset), "EX", 86_400)
      .catch(() => undefined);
  }

  if (added > 0) {
    void enrichColoradoSosBatch(5).catch(() => undefined);
  }
  if (added > 0 || updated > 0) {
    scheduleGoogleSheetsSectionSync("Colorado SOS");
  }

  return {
    fetched: page.entities.length,
    added,
    updated,
    nextOffset,
  };
}

export async function listColoradoSosRecords(params: {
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
    filter.$or = [{ entityName: rx }, { entityId: rx }, { agentName: rx }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { city: locRx },
          { state: locRx },
          { principalAddress: locRx },
          { zipCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.entityStatus = new RegExp(escapeRegex(params.status.trim()), "i");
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
    ColoradoSosEntity.find(filter)
      .select("-rawPayload")
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    ColoradoSosEntity.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, pageSize, total },
  };
}

export async function enrichColoradoSosContacts(id: string) {
  const entity = await ColoradoSosEntity.findById(id).lean();
  if (!entity) {
    throw new Error("Colorado SOS record not found.");
  }

  await ColoradoSosEntity.updateOne(
    { _id: id },
    { $set: { enrichmentOutcome: "in_progress" } },
  );

  let foundEmail = entity.contactEmail || undefined;
  let foundPhone = entity.contactPhone || undefined;
  let foundWebsite = entity.website || undefined;
  let contactSource = entity.contactSource || undefined;

  const resolved = await resolveMultiProviderCompanyContact({
    companyName: entity.entityName,
    locationHint:
      [entity.city, entity.state || "CO"].filter(Boolean).join(", ") ||
      "Colorado, USA",
    existingWebsite: entity.website || undefined,
  });

  if (resolved.website) foundWebsite = resolved.website;
  if (resolved.email) {
    const usedElsewhere = await ColoradoSosEntity.countDocuments({
      _id: { $ne: entity._id },
      contactEmail: resolved.email,
    });
    if (usedElsewhere < 2) {
      foundEmail = resolved.email;
      contactSource = resolved.source || "multi_provider";
    }
  }
  if (resolved.phone && !foundPhone) {
    const usedElsewhere = await ColoradoSosEntity.countDocuments({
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

  const leadScore = computeColoradoSosScore({
    entityStatus: entity.entityStatus,
    principalAddress: entity.principalAddress || undefined,
    agentName: entity.agentName || undefined,
    website: website || undefined,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
  });

  return ColoradoSosEntity.findByIdAndUpdate(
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

export async function enrichColoradoSosBatch(limit = 10) {
  const cap = Math.min(25, Math.max(1, limit));
  const pending = await ColoradoSosEntity.find({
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
    const updated = await enrichColoradoSosContacts(String(item._id)).catch(
      () => null,
    );
    if (updated?.contactEmail || updated?.contactPhone) {
      enriched += 1;
    }
  }
  return { processed: pending.length, enriched };
}

export async function updateColoradoSosLead(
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
  return ColoradoSosEntity.findByIdAndUpdate(
    id,
    { $set: update },
    { returnDocument: "after" },
  )
    .select("-rawPayload")
    .lean();
}

export async function exportColoradoSosReadyCsv(params: {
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
    filter.$and = [{ $or: [{ entityName: rx }, { entityId: rx }, { agentName: rx }] }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { city: locRx },
          { state: locRx },
          { principalAddress: locRx },
          { zipCode: locRx },
        ],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.entityStatus = new RegExp(escapeRegex(params.status.trim()), "i");
  }

  const rows = await ColoradoSosEntity.find(filter)
    .select("entityName contactEmail contactPhone website")
    .sort({ createdAt: -1, leadScore: -1 })
    .lean();

  const lines: string[] = ["Name,Contact"];
  for (const row of rows) {
    const contact = [row.contactEmail, row.contactPhone, row.website]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" | ");
    if (!contact) continue;
    lines.push(`${escapeCsvCell(row.entityName)},${escapeCsvCell(contact)}`);
  }
  return lines.join("\n");
}
