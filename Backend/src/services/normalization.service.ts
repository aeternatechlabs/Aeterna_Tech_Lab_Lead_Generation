import crypto from "node:crypto";

const LEGAL_SUFFIX_REGEX =
  /\b(private limited|pvt\.?\s*ltd\.?|limited|ltd\.?|llp|limited liability partnership|opc|one person company|inc\.?|co\.?)\b/gi;

/**
 * Normalize an Indian organisation/business/college name strictly for candidate matching.
 * Never overwrites the stored legalName / businessName / institutionName.
 */
export function normalizeOrganisationName(rawName: string): string {
  return rawName
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(LEGAL_SUFFIX_REGEX, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeWebsiteDomain(urlOrHost?: string): string | undefined {
  if (!urlOrHost) return undefined;
  const trimmed = urlOrHost.trim();
  if (!trimmed) return undefined;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return undefined;
  }
}

export function normalizeIndianPhone(rawPhone?: string): string | undefined {
  if (!rawPhone) return undefined;
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 13) {
    return digits;
  }
  return undefined;
}

/**
 * 21-character MCA Corporate Identification Number (CIN):
 * e.g. U72900KA2020PTC131415 or L17110MH1973PLC019786
 */
export function validateCIN(cin?: string): boolean {
  if (!cin) return false;
  return /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(
    cin.trim().toUpperCase(),
  );
}

/**
 * 7-character MCA LLP Identification Number (e.g. AAA-1234 or AAB-9876)
 */
export function validateLLPIN(llpin?: string): boolean {
  if (!llpin) return false;
  return /^[A-Z]{3}-?[0-9]{4}$/.test(llpin.trim().toUpperCase());
}

const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * 15-character GSTIN format + official Modulo-36 checksum validation.
 */
export function validateGSTIN(gstin?: string): boolean {
  if (!gstin) return false;
  const clean = gstin.trim().toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(clean)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const code = GSTIN_CHARSET.indexOf(clean[i]);
    if (code === -1) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = code * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }

  const checkCode = (36 - (sum % 36)) % 36;
  return clean[14] === GSTIN_CHARSET[checkCode];
}

/**
 * Udyam Registration Number (e.g. UDYAM-MH-19-0001234)
 */
export function validateUdyamNumber(urn?: string): boolean {
  if (!urn) return false;
  return /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/.test(urn.trim().toUpperCase());
}

/**
 * AISHE Institutional Code (e.g. C-12345, U-0123, S-4567)
 */
export function validateAISHECode(code?: string): boolean {
  if (!code) return false;
  return /^[CUS]-[0-9]{3,6}$/.test(code.trim().toUpperCase());
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Deterministic SHA-256 hash of a raw source payload for incremental change detection.
 */
export function computePayloadHash(payload: unknown): string {
  const canonical = JSON.stringify(sortKeysDeep(payload));
  return crypto.createHash("sha256").update(canonical).digest("hex");
}
