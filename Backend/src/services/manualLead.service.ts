import { ManualLead } from "../models/ManualLead";
import { resolveMultiProviderCompanyContact } from "./multiProviderContact.service";

export interface ManualLeadInput {
  companyName: string;
  contactName?: string;
  registrationNumber?: string;
  location?: string;
  industry?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  crmStage?: string;
  notes?: string;
  source?: "manual_form" | "manual_csv";
  createdBy?: string;
}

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

function normalizeWebsite(raw?: string): string | undefined {
  const val = String(raw || "").trim();
  if (!val) return undefined;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.includes(".")) return `https://${val}`;
  return undefined;
}

function normalizeEmail(raw?: string): string | undefined {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? val : undefined;
}

export function computeManualLeadScore(input: {
  companyName?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  location?: string;
  industry?: string;
}): number {
  let score = 0;
  if (input.companyName?.trim()) score += 15;
  if (input.contactEmail?.trim()) score += 30;
  if (input.contactPhone?.trim()) score += 20;
  if (input.website?.trim()) score += 15;
  if (input.contactName?.trim()) score += 10;
  if (input.location?.trim()) score += 5;
  if (input.industry?.trim()) score += 5;
  return Math.min(100, score);
}

function deriveOutcome(input: {
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
}) {
  if (input.contactEmail || input.contactPhone) {
    return "completed_with_contacts" as const;
  }
  if (input.website) {
    return "completed_website_only" as const;
  }
  return "pending" as const;
}

function buildFilter(params: {
  q?: string;
  location?: string;
  quickFilter?: string;
}) {
  const filter: Record<string, unknown> = {};

  if (params.q?.trim()) {
    const rx = new RegExp(escapeRegex(params.q.trim()), "i");
    filter.$or = [
      { companyName: rx },
      { contactName: rx },
      { contactEmail: rx },
      { contactPhone: rx },
      { registrationNumber: rx },
      { industry: rx },
    ];
  }

  if (params.location?.trim()) {
    filter.location = new RegExp(escapeRegex(params.location.trim()), "i");
  }

  switch (params.quickFilter) {
    case "needs_website":
      filter.website = { $in: [null, ""] };
      filter.contactEmail = { $in: [null, ""] };
      filter.contactPhone = { $in: [null, ""] };
      break;
    case "ready":
      filter.enrichmentOutcome = "completed_with_contacts";
      break;
    case "pending":
      filter.enrichmentOutcome = { $in: ["pending", "failed_provider", "failed_extraction"] };
      break;
    default:
      break;
  }

  return filter;
}

export async function listManualLeads(params: {
  q?: string;
  location?: string;
  quickFilter?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 15)));
  const filter = buildFilter(params);

  const [items, total] = await Promise.all([
    ManualLead.find(filter)
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    ManualLead.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, pageSize, total },
  };
}

export async function createManualLead(input: ManualLeadInput) {
  const companyName = String(input.companyName || "").trim();
  if (!companyName) {
    throw new Error("Company name is required.");
  }

  const contactName = String(input.contactName || "").trim() || undefined;
  const registrationNumber =
    String(input.registrationNumber || "").trim() || undefined;
  const location = String(input.location || "").trim() || undefined;
  const industry = String(input.industry || "").trim() || undefined;
  const website = normalizeWebsite(input.website);
  const contactEmail = normalizeEmail(input.contactEmail);
  const contactPhone = String(input.contactPhone || "").trim() || undefined;
  const notes = String(input.notes || "").trim() || undefined;
  const crmStage = String(input.crmStage || "new").trim() || "new";

  const enrichmentOutcome = deriveOutcome({
    contactEmail,
    contactPhone,
    website,
  });
  const leadScore = computeManualLeadScore({
    companyName,
    contactName,
    contactEmail,
    contactPhone,
    website,
    location,
    industry,
  });

  const created = await ManualLead.create({
    companyName,
    contactName,
    registrationNumber,
    location,
    industry,
    website,
    websiteVerified: Boolean(website),
    websiteStatus: website ? "website_active" : undefined,
    contactEmail,
    contactPhone,
    contactSource: contactEmail || contactPhone ? input.source || "manual_form" : undefined,
    enrichmentOutcome,
    leadScore,
    crmStage,
    notes,
    source: input.source || "manual_form",
    createdBy: input.createdBy,
  });

  return created.toObject();
}

export async function updateManualLead(
  id: string,
  patch: Partial<ManualLeadInput>,
) {
  const existing = await ManualLead.findById(id).lean();
  if (!existing) return null;

  const companyName =
    patch.companyName !== undefined
      ? String(patch.companyName).trim()
      : existing.companyName;
  if (!companyName) {
    throw new Error("Company name cannot be empty.");
  }

  const contactName =
    patch.contactName !== undefined
      ? String(patch.contactName).trim() || undefined
      : existing.contactName || undefined;
  const registrationNumber =
    patch.registrationNumber !== undefined
      ? String(patch.registrationNumber).trim() || undefined
      : existing.registrationNumber || undefined;
  const location =
    patch.location !== undefined
      ? String(patch.location).trim() || undefined
      : existing.location || undefined;
  const industry =
    patch.industry !== undefined
      ? String(patch.industry).trim() || undefined
      : existing.industry || undefined;
  const website =
    patch.website !== undefined
      ? normalizeWebsite(patch.website)
      : existing.website || undefined;
  const contactEmail =
    patch.contactEmail !== undefined
      ? normalizeEmail(patch.contactEmail)
      : existing.contactEmail || undefined;
  const contactPhone =
    patch.contactPhone !== undefined
      ? String(patch.contactPhone).trim() || undefined
      : existing.contactPhone || undefined;
  const crmStage =
    patch.crmStage !== undefined
      ? String(patch.crmStage).trim() || "new"
      : existing.crmStage || "new";
  const notes =
    patch.notes !== undefined
      ? String(patch.notes).trim() || undefined
      : existing.notes || undefined;

  const enrichmentOutcome = deriveOutcome({
    contactEmail,
    contactPhone,
    website,
  });
  const leadScore = computeManualLeadScore({
    companyName,
    contactName,
    contactEmail,
    contactPhone,
    website,
    location,
    industry,
  });

  return ManualLead.findByIdAndUpdate(
    id,
    {
      $set: {
        companyName,
        contactName,
        registrationNumber,
        location,
        industry,
        website,
        websiteVerified: Boolean(website),
        websiteStatus: website ? "website_active" : undefined,
        contactEmail,
        contactPhone,
        crmStage,
        notes,
        enrichmentOutcome,
        leadScore,
      },
    },
    { returnDocument: "after" },
  ).lean();
}

export async function deleteManualLead(id: string) {
  return ManualLead.findByIdAndDelete(id).lean();
}

export async function enrichManualLeadContacts(id: string) {
  const entity = await ManualLead.findById(id).lean();
  if (!entity) {
    throw new Error("Manual lead not found.");
  }

  await ManualLead.updateOne(
    { _id: id },
    { $set: { enrichmentOutcome: "in_progress" } },
  );

  let foundEmail = entity.contactEmail || undefined;
  let foundPhone = entity.contactPhone || undefined;
  let foundWebsite = entity.website || undefined;
  let contactSource = entity.contactSource || undefined;

  const resolved = await resolveMultiProviderCompanyContact({
    companyName: entity.companyName,
    locationHint: entity.location || undefined,
    existingWebsite: entity.website || undefined,
  });

  if (resolved.website) foundWebsite = resolved.website;
  if (resolved.email && !foundEmail) {
    foundEmail = resolved.email;
    contactSource = resolved.source || "multi_provider";
  }
  if (resolved.phone && !foundPhone) {
    foundPhone = resolved.phone;
    contactSource = contactSource || resolved.source || "multi_provider";
  }

  const enrichmentOutcome = foundEmail || foundPhone
    ? "completed_with_contacts"
    : foundWebsite
    ? "completed_website_only"
    : "completed_no_contacts";

  const leadScore = computeManualLeadScore({
    companyName: entity.companyName,
    contactName: entity.contactName || undefined,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
    website: foundWebsite,
    location: entity.location || undefined,
    industry: entity.industry || undefined,
  });

  return ManualLead.findByIdAndUpdate(
    id,
    {
      $set: {
        website: foundWebsite || undefined,
        websiteVerified: Boolean(foundWebsite),
        websiteStatus: foundWebsite ? "website_active" : "no_website_found",
        contactEmail: foundEmail || undefined,
        contactPhone: foundPhone || undefined,
        contactSource,
        enrichmentOutcome,
        leadScore,
        lastEnrichedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  ).lean();
}

export async function enrichManualLeadBatch(limit = 10) {
  const safeLimit = Math.min(25, Math.max(1, Number(limit || 10)));
  const candidates = await ManualLead.find({
    enrichmentOutcome: { $in: ["pending", "completed_website_only"] },
  })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .select("_id")
    .lean();

  let enriched = 0;
  for (const row of candidates) {
    const updated = await enrichManualLeadContacts(String(row._id)).catch(
      () => null,
    );
    if (updated?.enrichmentOutcome === "completed_with_contacts") {
      enriched += 1;
    }
  }
  return { processed: candidates.length, enriched };
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function mapHeaderKey(rawHeader: string): keyof ManualLeadInput | null {
  const h = rawHeader.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (["company name", "company", "business name", "name", "organisation", "organization", "entity name"].includes(h)) {
    return "companyName";
  }
  if (["contact name", "contact person", "person", "poc", "poc name", "owner", "full name"].includes(h)) {
    return "contactName";
  }
  if (["email", "contact email", "email address", "mail", "work email", "business email"].includes(h)) {
    return "contactEmail";
  }
  if (["phone", "contact phone", "mobile", "phone number", "telephone", "contact number", "contact"].includes(h)) {
    return "contactPhone";
  }
  if (["website", "url", "domain", "web", "site"].includes(h)) {
    return "website";
  }
  if (["location", "city", "state", "address", "city state", "country", "region"].includes(h)) {
    return "location";
  }
  if (["industry", "category", "sector", "type"].includes(h)) {
    return "industry";
  }
  if (["registration number", "reg no", "cin", "gst", "uei", "company number", "id"].includes(h)) {
    return "registrationNumber";
  }
  if (["stage", "crm stage", "status"].includes(h)) {
    return "crmStage";
  }
  if (["notes", "note", "remarks", "comment", "comments"].includes(h)) {
    return "notes";
  }
  return null;
}

export async function importManualLeadsCsv(
  csvText: string,
  createdBy?: string,
) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = rows[0].map(mapHeaderKey);
  if (!headers.includes("companyName")) {
    throw new Error(
      'CSV must include a "Company Name" or "Name" column header.',
    );
  }

  let added = 0;
  let skipped = 0;
  let failed = 0;
  const errors: Array<{ row: number; reason: string }> = [];

  for (let r = 1; r < rows.length; r += 1) {
    const rawRow = rows[r];
    const mapped: Partial<ManualLeadInput> = {};

    headers.forEach((key, colIdx) => {
      if (!key) return;
      const value = rawRow[colIdx]?.trim();
      if (!value) return;
      if (key === "contactPhone" && !value.includes("@") && mapped.contactPhone) {
        return;
      }
      if (key === "contactPhone" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        mapped.contactEmail = mapped.contactEmail || value;
        return;
      }
      (mapped as Record<string, string>)[key] = value;
    });

    if (!mapped.companyName?.trim()) {
      failed += 1;
      errors.push({ row: r + 1, reason: "Missing company name." });
      continue;
    }

    const emailClean = normalizeEmail(mapped.contactEmail);
    const nameRx = new RegExp(`^${escapeRegex(mapped.companyName.trim())}$`, "i");
    const dupQuery: Record<string, unknown> = emailClean
      ? { $or: [{ companyName: nameRx, contactEmail: emailClean }, { companyName: nameRx }] }
      : { companyName: nameRx };

    const exists = await ManualLead.findOne(dupQuery).select("_id").lean();
    if (exists) {
      skipped += 1;
      continue;
    }

    try {
      await createManualLead({
        ...mapped,
        companyName: mapped.companyName.trim(),
        contactEmail: emailClean,
        source: "manual_csv",
        createdBy,
      });
      added += 1;
    } catch (err) {
      failed += 1;
      errors.push({
        row: r + 1,
        reason: err instanceof Error ? err.message : "Failed to save row.",
      });
    }
  }

  return {
    totalRows: rows.length - 1,
    added,
    skipped,
    failed,
    errors: errors.slice(0, 20),
  };
}

export async function exportManualLeadsCsv(params: {
  q?: string;
  location?: string;
  quickFilter?: string;
}) {
  const filter = buildFilter(params);
  const rows = await ManualLead.find(filter)
    .sort({ createdAt: -1, leadScore: -1 })
    .lean();

  const header = [
    "Company Name",
    "Contact Name",
    "Email",
    "Phone",
    "Website",
    "Location",
    "Industry",
    "Registration Number",
    "Stage",
    "Score",
    "Notes",
  ].join(",");

  const lines = rows.map((r) =>
    [
      escapeCsvCell(r.companyName),
      escapeCsvCell(r.contactName),
      escapeCsvCell(r.contactEmail),
      escapeCsvCell(r.contactPhone),
      escapeCsvCell(r.website),
      escapeCsvCell(r.location),
      escapeCsvCell(r.industry),
      escapeCsvCell(r.registrationNumber),
      escapeCsvCell(r.crmStage),
      escapeCsvCell(r.leadScore),
      escapeCsvCell(r.notes),
    ].join(","),
  );

  return [header, ...lines].join("\n");
}

export function getManualLeadsCsvTemplate(): string {
  return [
    "Company Name,Contact Name,Email,Phone,Website,Location,Industry,Registration Number,Notes",
    "Acme Tech Solutions,Rahul Sharma,info@acmetech.example,+91 9876543210,https://acmetech.example,Bengaluru India,IT Services,U72900KA2024PTC123456,Interested in web development",
  ].join("\n");
}
