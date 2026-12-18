import { TenderbTender } from "../models/TenderbTender";
import { redis } from "../config/redis";
import {
  computeTenderbScore,
  fetchTenderbPage,
  normalizeTenderbItem,
} from "../integrations/tenderb.client";
import { resolveMultiProviderCompanyContact } from "./multiProviderContact.service";

const TENDERB_SYNC_OFFSET_KEY = "tenderb:sync_offset";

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

export async function syncTenderbLive(params: {
  limit?: number;
  offset?: number;
  keyword?: string;
  country?: string;
}): Promise<{
  fetched: number;
  added: number;
  updated: number;
  totalRecords: number;
  nextOffset: number;
}> {
  const limit = Math.min(100, Math.max(1, params.limit ?? 50));

  let offset = params.offset;
  if (offset === undefined) {
    const rawOffset =
      redis.status === "ready"
        ? await redis.get(TENDERB_SYNC_OFFSET_KEY).catch(() => null)
        : null;
    if (
      rawOffset !== null &&
      Number.isFinite(Number(rawOffset)) &&
      Number(rawOffset) >= 0
    ) {
      offset = Number(rawOffset);
    } else {
      offset = await TenderbTender.countDocuments({});
    }
  }

  const page = await fetchTenderbPage({
    limit,
    offset,
    keyword: params.keyword,
    country: params.country,
    openOnly: true,
  });

  let added = 0;
  let updated = 0;
  const now = new Date();

  for (const raw of page.tenders) {
    const normalized = normalizeTenderbItem(raw);
    if (!normalized) continue;

    const existing = await TenderbTender.findOne({
      sourceId: normalized.sourceId,
    })
      .select("_id website contactEmail contactPhone")
      .lean();

    if (!existing) {
      await TenderbTender.create({
        ...normalized,
        lastSyncedAt: now,
      });
      added += 1;
    } else {
      const score = computeTenderbScore({
        noticeType: normalized.noticeType,
        deadline: normalized.deadline,
        buyer: normalized.buyer,
        valueAmount: normalized.valueAmount,
        website: existing.website || undefined,
        contactEmail: existing.contactEmail || undefined,
        contactPhone: existing.contactPhone || undefined,
      });
      await TenderbTender.updateOne(
        { _id: existing._id },
        {
          $set: {
            source: normalized.source,
            country: normalized.country,
            buyer: normalized.buyer,
            title: normalized.title,
            description: normalized.description,
            summary: normalized.summary,
            noticeType: normalized.noticeType,
            nature: normalized.nature,
            cpv: normalized.cpv,
            valueAmount: normalized.valueAmount,
            valueCurrency: normalized.valueCurrency,
            postedDate: normalized.postedDate,
            deadline: normalized.deadline,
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

  const nextOffset =
    page.tenders.length < limit || offset + limit >= page.totalRecords
      ? 0
      : offset + limit;
  if (params.offset === undefined && redis.status === "ready") {
    await redis
      .set(TENDERB_SYNC_OFFSET_KEY, String(nextOffset), "EX", 86_400)
      .catch(() => undefined);
  }

  if (added > 0) {
    void enrichTenderbBatch(5).catch(() => undefined);
  }

  return {
    fetched: page.tenders.length,
    added,
    updated,
    totalRecords: page.totalRecords,
    nextOffset,
  };
}

export async function listTenderbRecords(params: {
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
    filter.$or = [{ title: rx }, { buyer: rx }, { sourceId: rx }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [{ country: locRx }, { source: locRx }, { nature: locRx }],
      },
    ];
  }
  if (params.status?.trim()) {
    filter.noticeType = new RegExp(escapeRegex(params.status.trim()), "i");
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
    TenderbTender.find(filter)
      .select("-rawPayload")
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    TenderbTender.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, pageSize, total },
  };
}

export async function enrichTenderbContacts(id: string) {
  const tender = await TenderbTender.findById(id).lean();
  if (!tender) {
    throw new Error("TenderB record not found.");
  }

  await TenderbTender.updateOne(
    { _id: id },
    { $set: { enrichmentOutcome: "in_progress" } },
  );

  let foundEmail = tender.contactEmail || undefined;
  let foundPhone = tender.contactPhone || undefined;
  let foundWebsite = tender.website || undefined;
  let contactSource = tender.contactSource || undefined;

  const lookupName = tender.buyer || tender.title;
  const resolved = await resolveMultiProviderCompanyContact({
    companyName: lookupName,
    locationHint: tender.country || "",
    existingWebsite: tender.website || undefined,
  });

  if (resolved.website) foundWebsite = resolved.website;
  if (resolved.email) {
    const usedElsewhere = await TenderbTender.countDocuments({
      _id: { $ne: tender._id },
      contactEmail: resolved.email,
    });
    if (usedElsewhere < 2) {
      foundEmail = resolved.email;
      contactSource = resolved.source || "multi_provider";
    }
  }
  if (resolved.phone && !foundPhone) {
    const usedElsewhere = await TenderbTender.countDocuments({
      _id: { $ne: tender._id },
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

  const leadScore = computeTenderbScore({
    noticeType: tender.noticeType,
    deadline: tender.deadline || undefined,
    buyer: tender.buyer || undefined,
    valueAmount: tender.valueAmount || undefined,
    website: website || undefined,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
  });

  return TenderbTender.findByIdAndUpdate(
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

export async function enrichTenderbBatch(limit = 10) {
  const cap = Math.min(25, Math.max(1, limit));
  const pending = await TenderbTender.find({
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
    const updated = await enrichTenderbContacts(String(item._id)).catch(
      () => null,
    );
    if (updated?.contactEmail || updated?.contactPhone) {
      enriched += 1;
    }
  }
  return { processed: pending.length, enriched };
}

export async function updateTenderbLead(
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
  return TenderbTender.findByIdAndUpdate(
    id,
    { $set: update },
    { returnDocument: "after" },
  )
    .select("-rawPayload")
    .lean();
}

export async function exportTenderbReadyCsv(params: {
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
    filter.$and = [{ $or: [{ title: rx }, { buyer: rx }, { sourceId: rx }] }];
  }
  if (params.location?.trim()) {
    const locRx = new RegExp(escapeRegex(params.location.trim()), "i");
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      { $or: [{ country: locRx }, { source: locRx }, { nature: locRx }] },
    ];
  }
  if (params.status?.trim()) {
    filter.noticeType = new RegExp(escapeRegex(params.status.trim()), "i");
  }

  const rows = await TenderbTender.find(filter)
    .select("title buyer contactEmail contactPhone website")
    .sort({ createdAt: -1, leadScore: -1 })
    .lean();

  const lines: string[] = ["Name,Contact"];
  for (const row of rows) {
    const contact = [row.contactEmail, row.contactPhone, row.website]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" | ");
    if (!contact) continue;
    lines.push(
      `${escapeCsvCell(row.buyer || row.title)},${escapeCsvCell(contact)}`,
    );
  }
  return lines.join("\n");
}
