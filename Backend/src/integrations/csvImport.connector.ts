import { parse } from "csv-parse/sync";
import type {
  BusinessIngestionInput,
  CollegeIngestionInput,
  CompanyIngestionInput,
} from "../services/deduplication.service";

type CsvRow = Record<string, string>;

function pickField(row: CsvRow, candidates: string[]): string | undefined {
  for (const key of Object.keys(row)) {
    const normalizedKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
    for (const candidate of candidates) {
      const normalizedCand = candidate.toLowerCase().replace(/[\s_-]+/g, "");
      if (normalizedKey === normalizedCand) {
        const val = row[key]?.trim();
        if (val) return val;
      }
    }
  }
  return undefined;
}

export function parseCsvRows(csvText: string): CsvRow[] {
  return parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  }) as CsvRow[];
}

export function mapCsvRowToCollegeInput(
  row: CsvRow,
  source = "aishe",
  rowIndex = 0,
): CollegeIngestionInput | null {
  const institutionName = pickField(row, [
    "institutionName",
    "collegeName",
    "universityName",
    "name",
  ]);
  if (!institutionName) return null;

  const aisheCode = pickField(row, ["aisheCode", "aisheId", "code"]);
  const state = pickField(row, ["state", "stateName"]);
  const district = pickField(row, ["district", "districtName"]);
  const sourceRecordId =
    aisheCode?.toUpperCase() ||
    `${institutionName.toLowerCase().replace(/\s+/g, "-")}-${state || "in"}-${rowIndex}`;

  return {
    source,
    sourceRecordId,
    rawPayload: row,
    institutionName,
    institutionType:
      pickField(row, ["institutionType", "type", "category"]) || "College",
    aisheCode,
    aicteId: pickField(row, ["aicteId", "permanentInstituteId", "pid"]),
    ugcRecognized:
      source === "ugc" ||
      pickField(row, ["ugcRecognized"])?.toLowerCase() === "true" ||
      pickField(row, ["ugcRecognized"])?.toLowerCase() === "yes",
    ugcReference: pickField(row, ["ugcReference", "ugcId"]),
    affiliatedUniversity: pickField(row, [
      "affiliatedUniversity",
      "universityAffiliation",
      "university",
    ]),
    managementType: pickField(row, ["managementType", "management"]),
    approvalStatus: pickField(row, ["approvalStatus", "status"]),
    recognitionStatus: pickField(row, ["recognitionStatus"]),
    academicYear: pickField(row, ["academicYear", "year"]),
    nirfCategory: pickField(row, ["nirfCategory"]),
    address: pickField(row, ["address", "location"]),
    city: pickField(row, ["city", "town"]),
    district,
    state,
    pincode: pickField(row, ["pincode", "pin"]),
    website: pickField(row, ["website", "url"]),
  };
}

export function mapCsvRowToBusinessInput(
  row: CsvRow,
  source = "csv_import",
  rowIndex = 0,
): BusinessIngestionInput | null {
  const businessName = pickField(row, [
    "businessName",
    "name",
    "shopName",
    "enterpriseName",
  ]);
  if (!businessName) return null;

  const gstin = pickField(row, ["gstin"]);
  const udyamNumber = pickField(row, ["udyamNumber", "udyam", "urn"]);
  const state = pickField(row, ["state", "stateName"]);
  const city = pickField(row, ["city", "town"]);
  const sourceRecordId =
    gstin?.toUpperCase() ||
    udyamNumber?.toUpperCase() ||
    pickField(row, ["sourceRecordId", "id", "osmId"]) ||
    `${businessName.toLowerCase().replace(/\s+/g, "-")}-${city || state || "in"}-${rowIndex}`;

  const msmeRaw = pickField(row, ["msmeCategory", "enterpriseType"]);
  const msmeCategory =
    msmeRaw === "Micro" || msmeRaw === "Small" || msmeRaw === "Medium"
      ? msmeRaw
      : undefined;

  return {
    source,
    sourceRecordId,
    rawPayload: row,
    businessName,
    category: pickField(row, ["category", "type", "shop"]) || "local_business",
    subCategory: pickField(row, ["subCategory"]),
    gstin,
    udyamNumber,
    msmeCategory,
    address: pickField(row, ["address", "location"]),
    city,
    district: pickField(row, ["district"]),
    state,
    pincode: pickField(row, ["pincode", "pin"]),
    website: pickField(row, ["website", "url"]),
  };
}

export function mapCsvRowToCompanyInput(
  row: CsvRow,
  source = "csv_import",
  rowIndex = 0,
): CompanyIngestionInput | null {
  const legalName = pickField(row, ["legalName", "companyName", "name"]);
  if (!legalName) return null;

  const cin = pickField(row, ["cin"]);
  const llpin = pickField(row, ["llpin"]);
  const state = pickField(row, ["state", "companyStateCode"]);
  const sourceRecordId =
    cin?.toUpperCase() ||
    llpin?.toUpperCase() ||
    `${legalName.toLowerCase().replace(/\s+/g, "-")}-${state || "in"}-${rowIndex}`;

  return {
    source,
    sourceRecordId,
    rawPayload: row,
    legalName,
    cin,
    llpin,
    gstin: pickField(row, ["gstin"]),
    companyStatus: pickField(row, ["companyStatus", "status"]),
    industrialClassification: pickField(row, [
      "industrialClassification",
      "industry",
    ]),
    registeredAddress: pickField(row, ["registeredAddress", "address"]),
    state,
    city: pickField(row, ["city"]),
    pincode: pickField(row, ["pincode", "pin"]),
    website: pickField(row, ["website", "url"]),
  };
}
