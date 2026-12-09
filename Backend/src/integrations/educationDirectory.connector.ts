import type { CollegeUpsertInput } from "../services/deduplication.service";
import {
  normalizeIndianCityOrDistrict,
  normalizeIndianPincode,
  normalizeIndianState,
} from "../services/geoNormalization.service";
import { normalizeWebsiteDomain } from "../services/normalization.service";
import type { OrganisationSource } from "../types/organisation.types";
import type { NormalizedConnectorRecord } from "./connector.interface";

export type EducationDirectorySource =
  | "aishe"
  | "ugc"
  | "aicte"
  | "nirf"
  | "state_directory";

const EDUCATION_SOURCE_METADATA: Record<
  EducationDirectorySource,
  { portalUrl: string; license: string; attribution: string; confidence: number }
> = {
  aishe: {
    portalUrl: "https://aishe.gov.in/",
    license: "Govt. of India Open Data / Public Educational Directory",
    attribution: "AISHE — Ministry of Education, Government of India",
    confidence: 0.92,
  },
  ugc: {
    portalUrl: "https://www.ugc.gov.in/",
    license: "Official UGC Public University Directory",
    attribution: "University Grants Commission (UGC), India",
    confidence: 0.93,
  },
  aicte: {
    portalUrl: "https://www.aicte-india.org/",
    license: "Official AICTE Approved Institutions Directory",
    attribution: "All India Council for Technical Education (AICTE)",
    confidence: 0.91,
  },
  nirf: {
    portalUrl: "https://www.nirfindia.org/",
    license: "Official NIRF Published Rankings (Supplementary)",
    attribution: "National Institutional Ranking Framework (NIRF)",
    confidence: 0.88,
  },
  state_directory: {
    portalUrl: "https://data.gov.in/",
    license: "State Higher Education Public Directory",
    attribution: "State Higher Education Department",
    confidence: 0.84,
  },
};

function pickCol(
  row: Record<string, unknown>,
  candidates: string[],
): string | undefined {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    const clean = k.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (v !== undefined && v !== null && String(v).trim()) {
      map.set(clean, String(v).trim());
    }
  }
  for (const cand of candidates) {
    const val = map.get(cand.toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (val) return val;
  }
  return undefined;
}

export function normalizeEducationDirectoryRows(
  source: EducationDirectorySource,
  rows: Record<string, unknown>[],
): {
  colleges: CollegeUpsertInput[];
  connectorRecords: NormalizedConnectorRecord<Record<string, unknown>>[];
} {
  const meta = EDUCATION_SOURCE_METADATA[source];
  const now = new Date();
  const colleges: CollegeUpsertInput[] = [];
  const connectorRecords: NormalizedConnectorRecord<Record<string, unknown>>[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const institutionName = pickCol(row, [
      "institutionName",
      "collegeName",
      "universityName",
      "instituteName",
      "name",
    ]);
    if (!institutionName) continue;

    const aisheCode = pickCol(row, ["aisheCode", "aisheId", "aishe"]);
    const aicteId = pickCol(row, [
      "aicteId",
      "permanentInstituteId",
      "pid",
      "aicteCode",
    ]);
    const ugcReference = pickCol(row, ["ugcReference", "ugcId", "ugcCode"]);
    const state = normalizeIndianState(pickCol(row, ["state", "stateName"]));
    const district = normalizeIndianCityOrDistrict(
      pickCol(row, ["district", "districtName"]),
    );
    const city = normalizeIndianCityOrDistrict(
      pickCol(row, ["city", "location", "town"]),
    );
    const pincode = normalizeIndianPincode(pickCol(row, ["pincode", "pin"]));
    const rawWeb = pickCol(row, ["officialWebsite", "website", "url"]);
    const domain = normalizeWebsiteDomain(rawWeb);
    const website = domain ? `https://${domain}` : undefined;
    const rankRaw = pickCol(row, ["nirfRank", "rank"]);
    const nirfRank = rankRaw && Number.isFinite(Number(rankRaw))
      ? Number(rankRaw)
      : undefined;

    const institutionType =
      pickCol(row, ["institutionType", "universityType", "type", "category"]) ||
      (source === "ugc"
        ? "University"
        : source === "aicte"
          ? "Engineering / Technical"
          : "College");

    const sourceRecordId =
      aisheCode?.toUpperCase() ||
      aicteId ||
      ugcReference ||
      `${source}-${i + 1}-${institutionName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 18)}`;

    const collegeInput: CollegeUpsertInput = {
      institutionName,
      institutionType,
      aisheCode: aisheCode?.toUpperCase(),
      aicteId,
      ugcRecognized:
        source === "ugc" ||
        pickCol(row, ["ugcRecognized"])?.toLowerCase() === "true",
      ugcReference,
      affiliatedUniversity: pickCol(row, [
        "affiliatedUniversity",
        "universityAffiliation",
        "universityName",
      ]),
      managementType: pickCol(row, ["managementType", "management"]),
      approvalStatus:
        pickCol(row, ["approvalStatus", "status"]) ||
        (source === "aicte" ? "AICTE Approved" : undefined),
      recognitionStatus:
        pickCol(row, ["recognitionStatus"]) ||
        (source === "ugc" ? "UGC Recognized" : undefined),
      academicYear: pickCol(row, ["academicYear", "year"]),
      nirfRank,
      nirfCategory:
        source === "nirf" ? pickCol(row, ["category", "nirfCategory"]) : undefined,
      address: pickCol(row, ["address", "fullAddress"]),
      city,
      district,
      state,
      pincode,
      website,
      source: source as OrganisationSource,
      sourceRecordId,
      sourceUrl: meta.portalUrl,
      license: meta.license,
      attribution: meta.attribution,
      sourceConfidence: meta.confidence,
      rawPayload: row,
    };

    colleges.push(collegeInput);
    connectorRecords.push({
      sourceName: source,
      sourceRecordId,
      entityType: institutionType.toLowerCase().includes("university")
        ? "university"
        : "college",
      originalData: row,
      normalizedData: collegeInput as unknown as Record<string, unknown>,
      sourceUrl: meta.portalUrl,
      observedAt: now,
      lastUpdatedAt: now,
      license: meta.license,
      attribution: meta.attribution,
      confidence: meta.confidence,
    });
  }

  return { colleges, connectorRecords };
}
