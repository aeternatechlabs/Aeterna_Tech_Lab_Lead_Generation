import { validateGSTIN } from "../services/normalization.service";

export interface GstTaxpayerProfile {
  gstin: string;
  legalName?: string;
  tradeName?: string;
  registrationStatus?: string;
  registrationDate?: Date;
  principalAddress?: string;
  constitution?: string;
  taxpayerType?: string;
  lastVerifiedAt: Date;
  source: string;
}

export interface GstVerificationResult {
  status:
    | "verified"
    | "invalid_format"
    | "credentials_required"
    | "provider_error"
    | "not_found";
  formatValid: boolean;
  profile?: GstTaxpayerProfile;
  error?: string;
}

export function isGstProviderConfigured(): boolean {
  return Boolean(
    process.env.GST_API_KEY?.trim() &&
      process.env.GST_PROVIDER_BASE_URL?.trim(),
  );
}

/**
 * Authorized GSTIN taxpayer verification via configured GSP API.
 * Never scrapes the public GST portal or bypasses CAPTCHA/OTP.
 */
export async function verifyGstinWithProvider(
  rawGstin: string,
): Promise<GstVerificationResult> {
  const gstin = rawGstin.trim().toUpperCase();
  const formatValid = validateGSTIN(gstin);
  if (!formatValid) {
    return {
      status: "invalid_format",
      formatValid: false,
      error: "Invalid 15-character GSTIN format or checksum.",
    };
  }

  if (!isGstProviderConfigured()) {
    return {
      status: "credentials_required",
      formatValid: true,
      error: "GST_API_KEY and GST_PROVIDER_BASE_URL are required for live GSP verification.",
    };
  }

  try {
    const baseUrl = process.env.GST_PROVIDER_BASE_URL!.replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/taxpayer/${encodeURIComponent(gstin)}`, {
      headers: {
        Accept: "application/json",
        "x-api-key": process.env.GST_API_KEY!.trim(),
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (res.status === 404) {
      return { status: "not_found", formatValid: true };
    }
    if (!res.ok) {
      return {
        status: "provider_error",
        formatValid: true,
        error: `GSP API returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as Record<string, unknown>;
    const regDateRaw = body.registrationDate || body.rgdt;
    const regDate =
      typeof regDateRaw === "string" && !Number.isNaN(new Date(regDateRaw).getTime())
        ? new Date(regDateRaw)
        : undefined;

    return {
      status: "verified",
      formatValid: true,
      profile: {
        gstin,
        legalName: String(body.legalName || body.lgnm || "").trim() || undefined,
        tradeName: String(body.tradeName || body.tradeNam || "").trim() || undefined,
        registrationStatus: String(body.status || body.sts || "").trim() || undefined,
        registrationDate: regDate,
        principalAddress: String(body.address || "").trim() || undefined,
        constitution: String(body.constitution || body.ctb || "").trim() || undefined,
        taxpayerType: String(body.taxpayerType || body.dty || "").trim() || undefined,
        lastVerifiedAt: new Date(),
        source: "authorized_gsp",
      },
    };
  } catch (err) {
    return {
      status: "provider_error",
      formatValid: true,
      error: err instanceof Error ? err.message : "GST lookup failed",
    };
  }
}
