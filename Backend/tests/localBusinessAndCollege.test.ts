import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeEducationDirectoryRows } from "../src/integrations/educationDirectory.connector";
import { searchGooglePlacesText } from "../src/integrations/googlePlaces.client";
import {
  mapOsmTagsToCategory,
  OSM_ODBL_LICENSE,
  parseOsmElements,
  type OsmElementRaw,
} from "../src/integrations/osm.connector";
import {
  haversineDistanceMeters,
  normalizeIndianCityOrDistrict,
  normalizeIndianPincode,
  normalizeIndianState,
} from "../src/services/geoNormalization.service";

describe("Phase 1–12: Local Business & College Intelligence", () => {
  const originalApproved = process.env.GOOGLE_PLACES_APPROVED;
  const originalKey = process.env.GOOGLE_PLACES_API_KEY;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalApproved === undefined) {
      delete process.env.GOOGLE_PLACES_APPROVED;
    } else {
      process.env.GOOGLE_PLACES_APPROVED = originalApproved;
    }
    if (originalKey === undefined) {
      delete process.env.GOOGLE_PLACES_API_KEY;
    } else {
      process.env.GOOGLE_PLACES_API_KEY = originalKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("normalizes Indian states, UTs, cities, PIN codes, and geo-proximity", () => {
    expect(normalizeIndianState("orissa")).toBe("Odisha");
    expect(normalizeIndianState("Pondicherry")).toBe("Puducherry");
    expect(normalizeIndianState("NCT of Delhi")).toBe("Delhi");
    expect(normalizeIndianState("uttaranchal")).toBe("Uttarakhand");
    expect(normalizeIndianCityOrDistrict("Bangalore")).toBe("Bengaluru");
    expect(normalizeIndianCityOrDistrict("poona")).toBe("Pune");
    expect(normalizeIndianPincode("411001")).toBe("411001");
    expect(normalizeIndianPincode("012345")).toBeUndefined();

    const sameSpot = haversineDistanceMeters(18.5204, 73.8567, 18.5208, 73.857);
    const farBranch = haversineDistanceMeters(18.5204, 73.8567, 19.076, 72.8777);
    expect(sameSpot).toBeLessThan(150);
    expect(farBranch).toBeGreaterThan(100_000);
  });

  it("parses 100 OSM local business & institution fixtures with ODbL attribution", () => {
    const states = ["Maharashtra", "Karnataka", "Delhi", "Tamil Nadu"];
    const tagTemplates: Array<Record<string, string>> = [
      { shop: "supermarket" },
      { amenity: "restaurant" },
      { amenity: "hospital" },
      { office: "it" },
      { industrial: "factory" },
    ];

    const elements: OsmElementRaw[] = Array.from({ length: 100 }, (_, i) => ({
      type: i % 5 === 4 ? "way" : "node",
      id: 100000 + i,
      lat: 18.5 + i * 0.001,
      lon: 73.8 + i * 0.001,
      tags: {
        name: `Sample Business ${i + 1}`,
        ...tagTemplates[i % tagTemplates.length],
        "addr:city": i % 2 === 0 ? "Pune" : "Bengaluru",
        "addr:state": states[i % states.length],
        "addr:postcode": "411001",
      },
    }));

    const parsed = parseOsmElements(elements);
    expect(parsed).toHaveLength(100);
    expect(parsed[0].sourceName).toBe("osm_extract");
    expect(parsed[0].sourceRecordId).toBe("node/100000");
    expect(parsed[0].license).toBe(OSM_ODBL_LICENSE);
    expect(parsed[0].attribution).toContain("OpenStreetMap");
    expect(parsed[4].sourceRecordId).toBe("way/100004");
    expect(mapOsmTagsToCategory({ amenity: "university" }).isEducational).toBe(true);
  });

  it("normalizes 100 AISHE/UGC/AICTE/NIRF college fixtures across states", () => {
    const aisheRows = Array.from({ length: 50 }, (_, i) => ({
      "AISHE Code": `C-${20000 + i}`,
      "Institution Name": `Engineering College ${i + 1}`,
      "Institution Type": "Engineering",
      "University Name": "Savitribai Phule Pune University",
      State: i % 2 === 0 ? "Maharashtra" : "Orissa",
      District: i % 2 === 0 ? "Pune" : "Khordha",
      Website: `https://college${i + 1}.edu.in`,
    }));
    const aicteRows = Array.from({ length: 25 }, (_, i) => ({
      "Permanent Institute ID": `1-9000${i}`,
      "Institution Name": `Polytechnic Institute ${i + 1}`,
      State: "Gujarat",
      District: "Ahmedabad",
      "Academic Year": "2025-26",
    }));
    const ugcRows = Array.from({ length: 15 }, (_, i) => ({
      "University Name": `State University ${i + 1}`,
      "University Type": "State University",
      "UGC Reference": `UGC-${i + 1}`,
      State: "Karnataka",
      Location: "Bengaluru",
    }));
    const nirfRows = Array.from({ length: 10 }, (_, i) => ({
      "Institution Name": `National Institute ${i + 1}`,
      Category: "Engineering",
      Rank: String(i + 1),
      State: "Tamil Nadu",
      City: "Madras",
    }));

    const aishe = normalizeEducationDirectoryRows("aishe", aisheRows);
    const aicte = normalizeEducationDirectoryRows("aicte", aicteRows);
    const ugc = normalizeEducationDirectoryRows("ugc", ugcRows);
    const nirf = normalizeEducationDirectoryRows("nirf", nirfRows);

    const total =
      aishe.colleges.length +
      aicte.colleges.length +
      ugc.colleges.length +
      nirf.colleges.length;
    expect(total).toBe(100);
    expect(aishe.colleges[1].state).toBe("Odisha");
    expect(aicte.colleges[0].approvalStatus).toBe("AICTE Approved");
    expect(ugc.colleges[0].ugcRecognized).toBe(true);
    expect(nirf.colleges[0].nirfRank).toBe(1);
    expect(nirf.colleges[0].city).toBe("Chennai");
  });

  it("blocks Google Places API calls unless explicitly approved", async () => {
    delete process.env.GOOGLE_PLACES_APPROVED;
    process.env.GOOGLE_PLACES_API_KEY = "test_key";
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const res = await searchGooglePlacesText({
      textQuery: "software companies in Pune",
    });

    expect(res.status).toBe("permission_required");
    expect(res.records).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
