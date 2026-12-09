import {
  normalizeIndianCityOrDistrict,
  normalizeIndianPincode,
  normalizeIndianState,
} from "../services/geoNormalization.service";
import { normalizeIndianPhone, normalizeWebsiteDomain } from "../services/normalization.service";
import { incrementRateWindow } from "../utils/redisCache";
import type { NormalizedConnectorRecord } from "./connector.interface";

export const OSM_ODBL_LICENSE = "ODbL-1.0";
export const OSM_ATTRIBUTION =
  "© OpenStreetMap contributors (https://www.openstreetmap.org/copyright)";

export interface OsmElementRaw {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface OsmMappedCategory {
  category: string;
  subCategory?: string;
  isEducational: boolean;
  institutionType?: string;
}

export function mapOsmTagsToCategory(
  tags: Record<string, string> = {},
): OsmMappedCategory {
  const amenity = (tags.amenity || "").toLowerCase();
  const shop = (tags.shop || "").toLowerCase();
  const tourism = (tags.tourism || "").toLowerCase();
  const office = (tags.office || "").toLowerCase();
  const industrial = (tags.industrial || tags.man_made || "").toLowerCase();
  const craft = (tags.craft || "").toLowerCase();
  const healthcare = (tags.healthcare || "").toLowerCase();

  if (amenity === "university") {
    return {
      category: "University",
      subCategory: "Higher Education",
      isEducational: true,
      institutionType: "University",
    };
  }
  if (amenity === "college") {
    return {
      category: "College",
      subCategory: "Higher Education",
      isEducational: true,
      institutionType: "College",
    };
  }
  if (amenity === "school") {
    return {
      category: "School",
      subCategory: "K-12 Education",
      isEducational: true,
      institutionType: "School",
    };
  }

  if (healthcare || amenity === "hospital" || amenity === "clinic" || amenity === "pharmacy") {
    return {
      category: "Healthcare",
      subCategory: healthcare || amenity,
      isEducational: false,
    };
  }

  if (amenity === "restaurant" || amenity === "cafe" || amenity === "fast_food") {
    return {
      category: "Restaurant & Food",
      subCategory: amenity,
      isEducational: false,
    };
  }

  if (tourism === "hotel" || tourism === "guest_house" || tourism === "resort") {
    return {
      category: "Hospitality & Hotel",
      subCategory: tourism,
      isEducational: false,
    };
  }

  if (industrial === "factory" || industrial === "works" || Boolean(tags.industrial)) {
    return {
      category: "Manufacturer & Factory",
      subCategory: industrial || "industrial",
      isEducational: false,
    };
  }

  if (office === "it" || office === "software" || office === "company") {
    return {
      category: "IT & Corporate Office",
      subCategory: office,
      isEducational: false,
    };
  }

  if (office) {
    return {
      category: "Professional Services",
      subCategory: office,
      isEducational: false,
    };
  }

  if (shop === "supermarket" || shop === "wholesale") {
    return {
      category: shop === "wholesale" ? "Wholesaler & Distributor" : "Retail & Supermarket",
      subCategory: shop,
      isEducational: false,
    };
  }

  if (shop) {
    return {
      category: "Shop & Retail",
      subCategory: shop,
      isEducational: false,
    };
  }

  if (craft) {
    return {
      category: "Service Provider",
      subCategory: craft,
      isEducational: false,
    };
  }

  return {
    category: "Local Business",
    subCategory: amenity || tourism || undefined,
    isEducational: false,
  };
}

function buildOsmAddress(tags: Record<string, string>): string | undefined {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] || tags["addr:neighbourhood"],
    tags["addr:city"] || tags["addr:town"] || tags["addr:village"],
    tags["addr:state"],
    tags["addr:postcode"],
  ]
    .map((v) => (v || "").trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : tags["addr:full"]?.trim() || undefined;
}

export function parseOsmElements(
  elements: OsmElementRaw[],
  fallbackState?: string,
): NormalizedConnectorRecord<OsmElementRaw>[] {
  const now = new Date();
  const out: NormalizedConnectorRecord<OsmElementRaw>[] = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const name = (tags.name || tags["name:en"] || "").trim();
    if (!name) continue;

    const mapped = mapOsmTagsToCategory(tags);
    const rawLat = el.lat ?? el.center?.lat;
    const rawLon = el.lon ?? el.center?.lon;
    const lat =
      typeof rawLat === "number" && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90
        ? rawLat
        : undefined;
    const lon =
      typeof rawLon === "number" && Number.isFinite(rawLon) && rawLon >= -180 && rawLon <= 180
        ? rawLon
        : undefined;
    const rawWebsite = tags.website || tags["contact:website"] || tags.url;
    const cleanDomain = normalizeWebsiteDomain(rawWebsite);
    const website = cleanDomain ? `https://${cleanDomain}` : undefined;
    const rawPhone = tags.phone || tags["contact:phone"] || tags["contact:mobile"];
    const phone = normalizeIndianPhone(rawPhone);
    const email = (tags.email || tags["contact:email"] || "").trim().toLowerCase() || undefined;
    const sourceRecordId = `${el.type}/${el.id}`;

    out.push({
      sourceName: "osm_extract",
      sourceRecordId,
      entityType: mapped.isEducational ? "college" : "local_business",
      originalData: el,
      normalizedData: {
        name,
        category: mapped.category,
        subCategory: mapped.subCategory,
        institutionType: mapped.institutionType,
        address: buildOsmAddress(tags),
        city: normalizeIndianCityOrDistrict(
          tags["addr:city"] || tags["addr:town"] || tags["addr:village"],
        ),
        district: normalizeIndianCityOrDistrict(tags["addr:district"]),
        state: normalizeIndianState(tags["addr:state"] || fallbackState),
        pincode: normalizeIndianPincode(tags["addr:postcode"]),
        latitude: typeof lat === "number" ? lat : undefined,
        longitude: typeof lon === "number" ? lon : undefined,
        website,
        phone,
        email,
        openingHours: tags.opening_hours?.trim() || undefined,
      },
      sourceUrl: `https://www.openstreetmap.org/${sourceRecordId}`,
      observedAt: now,
      lastUpdatedAt: now,
      license: OSM_ODBL_LICENSE,
      attribution: OSM_ATTRIBUTION,
      confidence: 0.72,
    });
  }

  return out;
}

const CITY_PILOT_BBOXES: Record<string, [number, number, number, number]> = {
  pune: [18.50, 73.82, 18.55, 73.89],
  bengaluru: [12.94, 77.56, 13.00, 77.64],
  mumbai: [18.92, 72.81, 19.08, 72.91],
  delhi: [28.60, 77.18, 28.67, 77.26],
  chennai: [13.04, 80.22, 13.10, 80.29],
  hyderabad: [17.37, 78.44, 17.45, 78.51],
  ahmedabad: [23.00, 72.54, 23.06, 72.61],
};

/**
 * Fetches OSM POIs for a single Indian city/district via Overpass API with strict
 * rate limits and small bounds. Never use for nationwide bulk polling.
 */
export async function fetchOsmCityOrDistrict(options: {
  city: string;
  state?: string;
  bbox?: [number, number, number, number];
  limit?: number;
}): Promise<{
  success: boolean;
  records: NormalizedConnectorRecord<OsmElementRaw>[];
  error?: string;
}> {
  const city = options.city.trim();
  if (!city && !options.bbox) {
    return { success: false, records: [], error: "City name or bbox is required for Overpass query." };
  }

  const { count } = await incrementRateWindow("rl:osm:overpass", 60);
  if (count > 10) {
    return {
      success: false,
      records: [],
      error: "OSM Overpass rate limit reached (max 10 queries/min). Use regional extract import for bulk ingestion.",
    };
  }

  const limit = Math.min(Math.max(1, options.limit || 50), 100);
  const safeCity = city.replace(/"/g, "");
  const bbox = options.bbox || CITY_PILOT_BBOXES[safeCity.toLowerCase()];
  const query = bbox
    ? `
[out:json][timeout:20];
(
  node["name"]["shop"](${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]});
  node["name"]["amenity"~"restaurant|cafe|hospital|clinic|college|university|school"](${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]});
  node["name"]["office"](${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]});
);
out center ${limit};
`.trim()
    : `
[out:json][timeout:20];
area["name"="${safeCity}"]["boundary"="administrative"]->.searchArea;
(
  node["name"]["shop"](area.searchArea);
  node["name"]["amenity"~"restaurant|cafe|hospital|clinic|college|university|school"](area.searchArea);
  node["name"]["office"](area.searchArea);
);
out center ${limit};
`.trim();

  const endpoints = process.env.OSM_OVERPASS_URL?.trim()
    ? [process.env.OSM_OVERPASS_URL.trim()]
    : [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
      ];

  let lastError = "Overpass API request failed.";
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "AeternaTechLabs-BI/1.0 (ODbL compliant)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(25_000),
      });

      if (!res.ok) {
        lastError = `Overpass API (${new URL(endpoint).hostname}) returned HTTP ${res.status}`;
        continue;
      }

      const rawText = await res.text();
      if (!rawText.trim().startsWith("{")) {
        lastError = `Overpass API (${new URL(endpoint).hostname}) returned non-JSON response`;
        continue;
      }
      const body = JSON.parse(rawText) as { elements?: OsmElementRaw[] };
      const elements = Array.isArray(body.elements) ? body.elements : [];
      return {
        success: true,
        records: parseOsmElements(elements, options.state),
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (city) {
    const nomRes = await fetchOsmViaNominatimPilot({
      city,
      state: options.state,
      limitPerCategory: Math.min(8, Math.ceil(limit / 5)),
    });
    if (nomRes.success) {
      return nomRes;
    }
    return {
      success: false,
      records: [],
      error: `${lastError}; Nominatim fallback: ${nomRes.error}`,
    };
  }

  return {
    success: false,
    records: [],
    error: lastError,
  };
}

interface NominatimItemRaw {
  osm_type?: "node" | "way" | "relation";
  osm_id?: number;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
}

/**
 * Rate-limited OSM Nominatim fallback for single-city pilot discovery when
 * public Overpass mirrors return 406/502/504. Strictly respects 1 req/sec and small limits.
 */
export async function fetchOsmViaNominatimPilot(options: {
  city: string;
  state?: string;
  categories?: string[];
  limitPerCategory?: number;
}): Promise<{
  success: boolean;
  records: NormalizedConnectorRecord<OsmElementRaw>[];
  error?: string;
}> {
  const city = options.city.trim();
  const state = (options.state || "").trim();
  const categories = options.categories || [
    "restaurant",
    "hospital",
    "hotel",
    "supermarket",
    "college",
  ];
  const limit = Math.min(Math.max(1, options.limitPerCategory || 8), 15);
  const elements: OsmElementRaw[] = [];
  const seenIds = new Set<string>();
  let lastErr: string | undefined;

  for (let i = 0; i < categories.length; i++) {
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }
    const cat = categories[i];
    const q = [cat, city, state, "India"].filter(Boolean).join(", ");
    const params = new URLSearchParams({
      q,
      format: "jsonv2",
      addressdetails: "1",
      extratags: "1",
      countrycodes: "in",
      limit: String(limit),
    });

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: {
            Accept: "application/json",
            "User-Agent": "AeternaTechLabs-BI/1.0 (contact@aeternatechlabs.com)",
          },
          signal: AbortSignal.timeout(12_000),
        },
      );
      if (!res.ok) {
        lastErr = `Nominatim returned HTTP ${res.status}`;
        continue;
      }
      const rows = (await res.json()) as NominatimItemRaw[];
      if (!Array.isArray(rows)) continue;

      for (const row of rows) {
        if (!row.osm_type || !row.osm_id || !row.name) continue;
        const key = `${row.osm_type}/${row.osm_id}`;
        if (seenIds.has(key)) continue;
        seenIds.add(key);

        const addr = row.address || {};
        const extra = row.extratags || {};
        const tags: Record<string, string> = {
          ...extra,
          name: row.name,
          ...(row.category && row.type ? { [row.category]: row.type } : {}),
          ...(addr.road ? { "addr:street": addr.road } : {}),
          ...(addr.suburb ? { "addr:suburb": addr.suburb } : {}),
          ...(addr.city || addr.town ? { "addr:city": addr.city || addr.town } : {}),
          ...(addr.state_district ? { "addr:district": addr.state_district } : {}),
          ...(addr.state ? { "addr:state": addr.state } : {}),
          ...(addr.postcode ? { "addr:postcode": addr.postcode } : {}),
        };

        const latNum = row.lat ? Number(row.lat) : undefined;
        const lonNum = row.lon ? Number(row.lon) : undefined;
        elements.push({
          type: row.osm_type,
          id: row.osm_id,
          lat: Number.isFinite(latNum) ? latNum : undefined,
          lon: Number.isFinite(lonNum) ? lonNum : undefined,
          tags,
        });
      }
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    success: elements.length > 0,
    records: parseOsmElements(elements, state),
    error: elements.length === 0 ? lastErr || "No OSM elements returned." : undefined,
  };
}
