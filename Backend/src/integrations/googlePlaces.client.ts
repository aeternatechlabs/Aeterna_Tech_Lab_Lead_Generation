import {
  normalizeIndianCityOrDistrict,
  normalizeIndianPincode,
  normalizeIndianState,
} from "../services/geoNormalization.service";
import { normalizeIndianPhone, normalizeWebsiteDomain } from "../services/normalization.service";
import { incrementRateWindow } from "../utils/redisCache";
import type { NormalizedConnectorRecord } from "./connector.interface";

const GOOGLE_PLACES_TEXT_SEARCH_URL =
  "https://places.googleapis.com/v1/places:searchText";

const GOOGLE_PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.types",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.regularOpeningHours.weekdayDescriptions",
].join(",");

export function isGooglePlacesApprovedAndConfigured(): boolean {
  return (
    process.env.GOOGLE_PLACES_APPROVED === "true" &&
    Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim())
  );
}

interface GooglePlaceRaw {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  types?: string[];
  websiteUri?: string;
  nationalPhoneNumber?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
}

export async function searchGooglePlacesText(options: {
  textQuery: string;
  city?: string;
  state?: string;
  maxResultCount?: number;
}): Promise<{
  status: "ok" | "permission_required" | "credentials_required" | "rate_limited" | "error";
  records: NormalizedConnectorRecord<GooglePlaceRaw>[];
  error?: string;
}> {
  if (process.env.GOOGLE_PLACES_APPROVED !== "true") {
    return {
      status: "permission_required",
      records: [],
      error: "Google Places API calls require explicit budget & terms approval (GOOGLE_PLACES_APPROVED=true).",
    };
  }
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: "credentials_required",
      records: [],
      error: "GOOGLE_PLACES_API_KEY is not configured.",
    };
  }

  const { count } = await incrementRateWindow("rl:google:places", 60);
  if (count > 20) {
    return {
      status: "rate_limited",
      records: [],
      error: "Google Places per-minute rate limit reached.",
    };
  }

  try {
    const res = await fetch(GOOGLE_PLACES_TEXT_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": GOOGLE_PLACES_FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: options.textQuery,
        maxResultCount: Math.min(Math.max(1, options.maxResultCount || 10), 20),
        regionCode: "IN",
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      return {
        status: "error",
        records: [],
        error: `Google Places API returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as { places?: GooglePlaceRaw[] };
    const places = Array.isArray(body.places) ? body.places : [];
    const now = new Date();

    const records: NormalizedConnectorRecord<GooglePlaceRaw>[] = places
      .filter((p) => p.id && p.displayName?.text)
      .map((p) => {
        const domain = normalizeWebsiteDomain(p.websiteUri);
        const addr = p.formattedAddress || "";
        const pinMatch = addr.match(/\b([1-9][0-9]{5})\b/);
        return {
          sourceName: "google_places",
          sourceRecordId: p.id!,
          entityType: "local_business",
          originalData: p,
          normalizedData: {
            name: p.displayName!.text!.trim(),
            category: p.types?.[0]?.replace(/_/g, " ") || "Local Business",
            address: addr || undefined,
            city: normalizeIndianCityOrDistrict(options.city),
            state: normalizeIndianState(options.state),
            pincode: normalizeIndianPincode(pinMatch?.[1]),
            latitude: p.location?.latitude,
            longitude: p.location?.longitude,
            website: domain ? `https://${domain}` : undefined,
            phone: normalizeIndianPhone(p.nationalPhoneNumber),
            openingHours: p.regularOpeningHours?.weekdayDescriptions?.join(" | "),
          },
          sourceUrl: `https://www.google.com/maps/place/?q=place_id:${p.id}`,
          observedAt: now,
          lastUpdatedAt: now,
          license: "Google Maps Platform Terms",
          attribution: "Powered by Google",
          confidence: 0.85,
        };
      });

    return { status: "ok", records };
  } catch (err) {
    return {
      status: "error",
      records: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
