import crypto from "node:crypto";
import { redis } from "../config/redis";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Contact } from "../models/Contact";
import { KpppTender } from "../models/KpppTender";
import { CompaniesHouseCompany } from "../models/CompaniesHouseCompany";
import { SamGovEntity } from "../models/SamGovEntity";
import { ColoradoSosEntity } from "../models/ColoradoSosEntity";

export type GoogleSheetSection =
  | "Companies"
  | "Businesses"
  | "Colleges"
  | "KPPP"
  | "Companies House"
  | "SAM.gov"
  | "Colorado SOS";

export const ALL_GOOGLE_SHEET_SECTIONS: GoogleSheetSection[] = [
  "Companies",
  "Businesses",
  "Colleges",
  "KPPP",
  "Companies House",
  "SAM.gov",
  "Colorado SOS",
];

const LAST_SYNC_REDIS_PREFIX = "google_sheets:last_sync:";
const memoryLastSync = new Map<GoogleSheetSection, string>();
const pendingDebounceTimers = new Map<GoogleSheetSection, NodeJS.Timeout>();

export function getGoogleSheetsSyncConfig(): {
  configured: boolean;
  mode: "apps_script" | "service_account" | "none";
  webhookUrl?: string;
  spreadsheetId?: string;
  serviceAccountEmail?: string;
  privateKey?: string;
} {
  const webhookUrl = process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    return {
      configured: true,
      mode: "apps_script",
      webhookUrl,
    };
  }

  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();
  const privateKey = rawKey ? rawKey.replace(/\\n/g, "\n") : undefined;

  if (spreadsheetId && serviceAccountEmail && privateKey) {
    return {
      configured: true,
      mode: "service_account",
      spreadsheetId,
      serviceAccountEmail,
      privateKey,
    };
  }

  return { configured: false, mode: "none" };
}

async function getLastSyncTimestamp(
  section: GoogleSheetSection,
): Promise<Date | null> {
  const key = `${LAST_SYNC_REDIS_PREFIX}${section}`;
  const raw =
    redis.status === "ready"
      ? await redis.get(key).catch(() => null)
      : memoryLastSync.get(section) || null;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function setLastSyncTimestamp(
  section: GoogleSheetSection,
  iso: string,
): Promise<void> {
  memoryLastSync.set(section, iso);
  if (redis.status === "ready") {
    await redis
      .set(`${LAST_SYNC_REDIS_PREFIX}${section}`, iso, "EX", 30 * 86_400)
      .catch(() => undefined);
  }
}

const SHEET_HEADERS = [
  "Record ID",
  "Name",
  "Identifier",
  "Location",
  "Email",
  "Phone",
  "Website",
  "Status",
  "Score",
  "Updated At",
];

async function attachPrimaryContactsMap(
  entityType: "company" | "business" | "college",
  ids: unknown[],
): Promise<Map<string, { email?: string; phone?: string }>> {
  const map = new Map<string, { email?: string; phone?: string }>();
  if (ids.length === 0) return map;
  const contacts = await Contact.find({
    entityType,
    entityId: { $in: ids },
    enrichmentStatus: { $ne: "suppressed" },
  })
    .select("entityId email phone")
    .lean();

  for (const c of contacts) {
    const k = String(c.entityId);
    const cur = map.get(k) || {};
    if (!cur.email && c.email) cur.email = c.email;
    if (!cur.phone && c.phone) cur.phone = c.phone;
    map.set(k, cur);
  }
  return map;
}

async function buildSectionRows(
  section: GoogleSheetSection,
  since: Date | null,
  limit = 500,
): Promise<string[][]> {
  const dateFilter = since ? { updatedAt: { $gt: since } } : {};

  if (section === "Companies") {
    const docs = await Company.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("legalName cin llpin state enrichmentOutcome website leadScore updatedAt")
      .lean();
    const contacts = await attachPrimaryContactsMap(
      "company",
      docs.map((d) => d._id),
    );
    return docs.map((d) => {
      const c = contacts.get(String(d._id));
      return [
        String(d._id),
        d.legalName || "",
        d.cin || d.llpin || "",
        d.state || "",
        c?.email || "",
        c?.phone || "",
        d.website || "",
        d.enrichmentOutcome || "pending",
        String(d.leadScore ?? 0),
        d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
      ];
    });
  }

  if (section === "Businesses") {
    const docs = await Business.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("businessName gstin city state enrichmentOutcome website leadScore updatedAt")
      .lean();
    const contacts = await attachPrimaryContactsMap(
      "business",
      docs.map((d) => d._id),
    );
    return docs.map((d) => {
      const c = contacts.get(String(d._id));
      return [
        String(d._id),
        d.businessName || "",
        d.gstin || "",
        [d.city, d.state].filter(Boolean).join(", "),
        c?.email || "",
        c?.phone || "",
        d.website || "",
        d.enrichmentOutcome || "pending",
        String(d.leadScore ?? 0),
        d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
      ];
    });
  }

  if (section === "Colleges") {
    const docs = await College.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("institutionName aisheCode district state enrichmentOutcome website leadScore updatedAt")
      .lean();
    const contacts = await attachPrimaryContactsMap(
      "college",
      docs.map((d) => d._id),
    );
    return docs.map((d) => {
      const c = contacts.get(String(d._id));
      return [
        String(d._id),
        d.institutionName || "",
        d.aisheCode || "",
        [d.district, d.state].filter(Boolean).join(", "),
        c?.email || "",
        c?.phone || "",
        d.website || "",
        d.enrichmentOutcome || "pending",
        String(d.leadScore ?? 0),
        d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
      ];
    });
  }

  if (section === "KPPP") {
    const docs = await KpppTender.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("tenderId tenderReferenceNumber tenderTitle department district contactEmail contactPhone status leadScore updatedAt")
      .lean();
    return docs.map((d) => [
      String(d._id),
      d.tenderTitle || "",
      d.tenderReferenceNumber || d.tenderId || "",
      [d.department, d.district].filter(Boolean).join(" · "),
      d.contactEmail || "",
      d.contactPhone || "",
      "",
      d.status || "",
      String(d.leadScore ?? 0),
      d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
    ]);
  }

  if (section === "Companies House") {
    const docs = await CompaniesHouseCompany.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("companyNumber companyName region locality contactEmail contactPhone website enrichmentOutcome leadScore updatedAt")
      .lean();
    return docs.map((d) => [
      String(d._id),
      d.companyName || "",
      d.companyNumber || "",
      [d.locality, d.region].filter(Boolean).join(", "),
      d.contactEmail || "",
      d.contactPhone || "",
      d.website || "",
      d.enrichmentOutcome || "pending",
      String(d.leadScore ?? 0),
      d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
    ]);
  }

  if (section === "SAM.gov") {
    const docs = await SamGovEntity.find(dateFilter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("ueiSAM legalBusinessName city stateOrProvince contactEmail contactPhone website enrichmentOutcome leadScore updatedAt")
      .lean();
    return docs.map((d) => [
      String(d._id),
      d.legalBusinessName || "",
      d.ueiSAM || "",
      [d.city, d.stateOrProvince].filter(Boolean).join(", "),
      d.contactEmail || "",
      d.contactPhone || "",
      d.website || "",
      d.enrichmentOutcome || "pending",
      String(d.leadScore ?? 0),
      d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
    ]);
  }

  // Colorado SOS
  const docs = await ColoradoSosEntity.find(dateFilter)
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select("entityId entityName city state contactEmail contactPhone website enrichmentOutcome leadScore updatedAt")
    .lean();
  return docs.map((d) => [
    String(d._id),
    d.entityName || "",
    d.entityId || "",
    [d.city, d.state].filter(Boolean).join(", "),
    d.contactEmail || "",
    d.contactPhone || "",
    d.website || "",
    d.enrichmentOutcome || "pending",
    String(d.leadScore ?? 0),
    d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
  ]);
}

async function pushViaAppsScript(
  webhookUrl: string,
  sheetName: GoogleSheetSection,
  rows: string[][],
): Promise<void> {
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_section",
        sheetName,
        headers: SHEET_HEADERS,
        rows: chunk,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(
        `Google Apps Script webhook failed (HTTP ${response.status}) for ${sheetName}.`,
      );
    }
  }
}

async function getServiceAccountAccessToken(
  email: string,
  privateKey: string,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  ).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    }),
  ).toString("base64url");

  const unsigned = `${header}.${claim}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(privateKey, "base64url");
  const jwt = `${unsigned}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!tokenRes.ok) {
    throw new Error(
      `Google OAuth token exchange failed (HTTP ${tokenRes.status}).`,
    );
  }
  const body = (await tokenRes.json()) as { access_token?: string };
  if (!body.access_token) {
    throw new Error("Google OAuth response did not include access_token.");
  }
  return body.access_token;
}

async function pushViaServiceAccount(params: {
  spreadsheetId: string;
  email: string;
  privateKey: string;
  sheetName: GoogleSheetSection;
  rows: string[][];
}): Promise<void> {
  const token = await getServiceAccountAccessToken(
    params.email,
    params.privateKey,
  );
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}`;
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  // 1. Ensure tab exists
  const metaRes = await fetch(`${baseUrl}?fields=sheets.properties.title`, {
    headers: authHeaders,
    signal: AbortSignal.timeout(15_000),
  });
  if (!metaRes.ok) {
    throw new Error(`Google Sheets metadata failed (HTTP ${metaRes.status}).`);
  }
  const metaBody = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const titles = new Set(
    (metaBody.sheets || []).map((s) => s.properties?.title || ""),
  );

  if (!titles.has(params.sheetName)) {
    await fetch(`${baseUrl}:batchUpdate`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: params.sheetName } } }],
      }),
      signal: AbortSignal.timeout(15_000),
    });
  }

  // 2. Read existing IDs from column A
  const colARange = `'${params.sheetName}'!A:A`;
  const existingRes = await fetch(
    `${baseUrl}/values/${encodeURIComponent(colARange)}`,
    { headers: authHeaders, signal: AbortSignal.timeout(15_000) },
  );
  const existingBody = existingRes.ok
    ? ((await existingRes.json()) as { values?: string[][] })
    : { values: [] };
  const existingIds = existingBody.values || [];

  if (existingIds.length === 0) {
    await fetch(
      `${baseUrl}/values/${encodeURIComponent(`'${params.sheetName}'!A1:J1`)}?valueInputOption=RAW`,
      {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ values: [SHEET_HEADERS] }),
        signal: AbortSignal.timeout(15_000),
      },
    );
  }

  const rowIndexById = new Map<string, number>();
  for (let i = 1; i < existingIds.length; i += 1) {
    const id = existingIds[i]?.[0];
    if (id) rowIndexById.set(id, i + 1);
  }

  const updates: Array<{ range: string; values: string[][] }> = [];
  const appends: string[][] = [];

  for (const row of params.rows) {
    const id = row[0];
    const rowNum = rowIndexById.get(id);
    if (rowNum) {
      updates.push({
        range: `'${params.sheetName}'!A${rowNum}:J${rowNum}`,
        values: [row],
      });
    } else {
      appends.push(row);
    }
  }

  if (updates.length > 0) {
    await fetch(`${baseUrl}/values:batchUpdate`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: updates,
      }),
      signal: AbortSignal.timeout(20_000),
    });
  }

  if (appends.length > 0) {
    await fetch(
      `${baseUrl}/values/${encodeURIComponent(`'${params.sheetName}'!A:J`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ values: appends }),
        signal: AbortSignal.timeout(20_000),
      },
    );
  }
}

export async function syncSectionToGoogleSheet(
  section: GoogleSheetSection,
  options?: { fullRefresh?: boolean; limit?: number },
): Promise<{ section: GoogleSheetSection; syncedRows: number; skipped?: string }> {
  const cfg = getGoogleSheetsSyncConfig();
  if (!cfg.configured) {
    return { section, syncedRows: 0, skipped: "not_configured" };
  }

  const since = options?.fullRefresh ? null : await getLastSyncTimestamp(section);
  const rows = await buildSectionRows(section, since, options?.limit ?? 500);
  if (rows.length === 0) {
    return { section, syncedRows: 0 };
  }

  if (cfg.mode === "apps_script" && cfg.webhookUrl) {
    await pushViaAppsScript(cfg.webhookUrl, section, rows);
  } else if (
    cfg.mode === "service_account" &&
    cfg.spreadsheetId &&
    cfg.serviceAccountEmail &&
    cfg.privateKey
  ) {
    await pushViaServiceAccount({
      spreadsheetId: cfg.spreadsheetId,
      email: cfg.serviceAccountEmail,
      privateKey: cfg.privateKey,
      sheetName: section,
      rows,
    });
  }

  await setLastSyncTimestamp(section, new Date().toISOString());
  return { section, syncedRows: rows.length };
}

export async function syncAllSectionsToGoogleSheet(options?: {
  fullRefresh?: boolean;
  sections?: GoogleSheetSection[];
  limitPerSection?: number;
}): Promise<{
  configured: boolean;
  mode: string;
  results: Array<{ section: GoogleSheetSection; syncedRows: number; skipped?: string }>;
}> {
  const cfg = getGoogleSheetsSyncConfig();
  if (!cfg.configured) {
    return { configured: false, mode: cfg.mode, results: [] };
  }

  const targetSections =
    options?.sections && options.sections.length > 0
      ? options.sections
      : ALL_GOOGLE_SHEET_SECTIONS;

  const results: Array<{
    section: GoogleSheetSection;
    syncedRows: number;
    skipped?: string;
  }> = [];

  for (const section of targetSections) {
    const res = await syncSectionToGoogleSheet(section, {
      fullRefresh: options?.fullRefresh,
      limit: options?.limitPerSection ?? 500,
    });
    results.push(res);
  }

  return {
    configured: true,
    mode: cfg.mode,
    results,
  };
}

export function scheduleGoogleSheetsSectionSync(
  section: GoogleSheetSection,
): void {
  if (!getGoogleSheetsSyncConfig().configured) return;
  const existing = pendingDebounceTimers.get(section);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingDebounceTimers.delete(section);
    void syncSectionToGoogleSheet(section).catch((err) => {
      console.warn(
        `[google-sheets] Auto-sync failed for ${section}:`,
        err instanceof Error ? err.message : err,
      );
    });
  }, 5_000);
  timer.unref();
  pendingDebounceTimers.set(section, timer);
}
