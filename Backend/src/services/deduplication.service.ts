import type { Types } from "mongoose";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { SourceRecord } from "../models/SourceRecord";
import {
  computePayloadHash,
  normalizeOrganisationName,
  validateAISHECode,
  validateCIN,
  validateGSTIN,
  validateLLPIN,
  validateUdyamNumber,
} from "./normalization.service";
import {
  haversineDistanceMeters,
  normalizeIndianCityOrDistrict,
  normalizeIndianPincode,
  normalizeIndianState,
} from "./geoNormalization.service";

export type UpsertAction = "added" | "updated" | "skipped";

export interface UpsertResult {
  action: UpsertAction;
  entityId: Types.ObjectId;
  candidateDuplicateOf?: Types.ObjectId;
}

export interface CompanyIngestionInput {
  source: string;
  sourceRecordId: string;
  rawPayload: Record<string, unknown>;
  sourceUpdatedAt?: Date;
  legalName: string;
  cin?: string;
  llpin?: string;
  gstin?: string;
  companyClass?: string;
  category?: string;
  subCategory?: string;
  rocCode?: string;
  authorizedCapital?: number;
  paidUpCapital?: number;
  incorporationDate?: Date;
  companyStatus?: string;
  listingStatus?: string;
  nicCode?: string;
  industrialClassification?: string;
  registeredAddress?: string;
  state?: string;
  city?: string;
  pincode?: string;
  website?: string;
}

export interface BusinessIngestionInput {
  source: string;
  sourceRecordId: string;
  rawPayload: Record<string, unknown>;
  sourceUpdatedAt?: Date;
  businessName: string;
  category: string;
  subCategory?: string;
  gstin?: string;
  udyamNumber?: string;
  msmeCategory?: "Micro" | "Small" | "Medium";
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  latitude?: number;
  longitude?: number;
  openingHours?: string;
  website?: string;
  sourceUrl?: string;
  license?: string;
  attribution?: string;
  sourceConfidence?: number;
}

export interface CollegeIngestionInput {
  source: string;
  sourceRecordId: string;
  rawPayload: Record<string, unknown>;
  sourceUpdatedAt?: Date;
  institutionName: string;
  institutionType: string;
  aisheCode?: string;
  aicteId?: string;
  ugcRecognized?: boolean;
  ugcReference?: string;
  affiliatedUniversity?: string;
  managementType?: string;
  approvalStatus?: string;
  recognitionStatus?: string;
  academicYear?: string;
  nirfRank?: number;
  nirfCategory?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  latitude?: number;
  longitude?: number;
  website?: string;
  sourceUrl?: string;
  license?: string;
  attribution?: string;
  sourceConfidence?: number;
}

export type CollegeUpsertInput = CollegeIngestionInput;

function mergeSourceIds(
  existing: Array<Record<string, unknown>> = [],
  incoming: {
    source: string;
    sourceRecordId: string;
    sourceUrl?: string;
    license?: string;
    attribution?: string;
    observedAt: Date;
  },
) {
  const filtered = existing.filter(
    (item) =>
      !(
        item.source === incoming.source &&
        item.sourceRecordId === incoming.sourceRecordId
      ),
  );
  return [...filtered, incoming];
}

async function upsertSourceSnapshot(params: {
  source: string;
  sourceRecordId: string;
  entityType: "company" | "business" | "college";
  entityId: Types.ObjectId;
  payloadHash: string;
  rawPayload: Record<string, unknown>;
  sourceUpdatedAt?: Date;
}) {
  await SourceRecord.findOneAndUpdate(
    { source: params.source, sourceRecordId: params.sourceRecordId },
    {
      $set: {
        entityType: params.entityType,
        entityId: params.entityId,
        payloadHash: params.payloadHash,
        rawPayload: params.rawPayload,
        sourceUpdatedAt: params.sourceUpdatedAt,
        fetchedAt: new Date(),
      },
    },
    { upsert: true, new: true },
  );
}

/**
 * Authoritative-identifier-first deduplication for Companies (CIN -> LLPIN -> source+sourceRecordId).
 * Name+State matches are flagged as candidateDuplicateOf for admin review rather than auto-merged.
 */
export async function upsertCompanyRecord(
  input: CompanyIngestionInput,
): Promise<UpsertResult> {
  const now = new Date();
  const payloadHash = computePayloadHash(input.rawPayload);
  const normalizedName = normalizeOrganisationName(input.legalName);

  const validCin = validateCIN(input.cin)
    ? input.cin!.trim().toUpperCase()
    : undefined;
  const validLlpin = validateLLPIN(input.llpin)
    ? input.llpin!.trim().toUpperCase()
    : undefined;
  const validGstin = validateGSTIN(input.gstin)
    ? input.gstin!.trim().toUpperCase()
    : undefined;

  // 1. Check exact source record first for fast incremental skip
  const existingSource = await SourceRecord.findOne({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  if (existingSource && existingSource.payloadHash === payloadHash) {
    await Company.updateOne(
      { _id: existingSource.entityId },
      { $set: { lastSyncedAt: now, lastSourceCheckedAt: now } },
    );
    return { action: "skipped", entityId: existingSource.entityId };
  }

  // 2. Authoritative identifier lookup
  const orMatchers: Record<string, unknown>[] = [];
  if (validCin) orMatchers.push({ cin: validCin });
  if (validLlpin) orMatchers.push({ llpin: validLlpin });
  orMatchers.push({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  const existing = await Company.findOne({ $or: orMatchers });

  const fields = {
    legalName: input.legalName.trim(),
    normalizedName,
    ...(validCin ? { cin: validCin } : {}),
    ...(validLlpin ? { llpin: validLlpin } : {}),
    ...(validGstin ? { gstin: validGstin } : {}),
    companyClass: input.companyClass,
    category: input.category,
    subCategory: input.subCategory,
    rocCode: input.rocCode,
    authorizedCapital: input.authorizedCapital,
    paidUpCapital: input.paidUpCapital,
    incorporationDate: input.incorporationDate,
    companyStatus: input.companyStatus,
    listingStatus: input.listingStatus,
    nicCode: input.nicCode,
    industrialClassification: input.industrialClassification,
    registeredAddress: input.registeredAddress,
    state: input.state,
    city: input.city,
    pincode: input.pincode,
    ...(input.website
      ? { website: input.website, websiteStatus: "website_found" as const }
      : {}),
    lastSyncedAt: now,
    lastSourceCheckedAt: now,
  };

  if (existing) {
    Object.assign(existing, fields);
    existing.lastSourceChangedAt = now;
    if (!existing.firstImportedAt) {
      existing.firstImportedAt = existing.discoveredAt || now;
    }
    await existing.save();
    await upsertSourceSnapshot({
      source: input.source,
      sourceRecordId: input.sourceRecordId,
      entityType: "company",
      entityId: existing._id,
      payloadHash,
      rawPayload: input.rawPayload,
      sourceUpdatedAt: input.sourceUpdatedAt,
    });
    return { action: "updated", entityId: existing._id };
  }

  // 3. Soft candidate match only (never auto-merge on name similarity alone)
  const softCandidate = input.state
    ? await Company.findOne({
        normalizedName,
        state: input.state,
      }).select("_id")
    : null;

  const created = await Company.create({
    ...fields,
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    discoveredAt: now,
    firstImportedAt: now,
    lastSourceChangedAt: now,
    ...(softCandidate ? { candidateDuplicateOf: softCandidate._id } : {}),
  });

  await upsertSourceSnapshot({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    entityType: "company",
    entityId: created._id,
    payloadHash,
    rawPayload: input.rawPayload,
    sourceUpdatedAt: input.sourceUpdatedAt,
  });

  return {
    action: "added",
    entityId: created._id,
    ...(softCandidate ? { candidateDuplicateOf: softCandidate._id } : {}),
  };
}

/**
 * Authoritative-identifier-first deduplication for General Businesses / MSMEs (GSTIN -> Udyam -> source+sourceRecordId).
 */
export async function upsertBusinessRecord(
  input: BusinessIngestionInput,
): Promise<UpsertResult> {
  const now = new Date();
  const payloadHash = computePayloadHash(input.rawPayload);
  const normalizedName =
    normalizeOrganisationName(input.businessName) ||
    input.businessName.trim().toLowerCase();

  const validGstin = validateGSTIN(input.gstin)
    ? input.gstin!.trim().toUpperCase()
    : undefined;
  const validUdyam = validateUdyamNumber(input.udyamNumber)
    ? input.udyamNumber!.trim().toUpperCase()
    : undefined;

  const existingSource = await SourceRecord.findOne({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  if (existingSource && existingSource.payloadHash === payloadHash) {
    await Business.updateOne(
      { _id: existingSource.entityId },
      { $set: { lastSyncedAt: now, lastSourceCheckedAt: now } },
    );
    return { action: "skipped", entityId: existingSource.entityId };
  }

  const normState = normalizeIndianState(input.state);
  const normCity = normalizeIndianCityOrDistrict(input.city);
  const normDistrict = normalizeIndianCityOrDistrict(input.district);
  const normPin = normalizeIndianPincode(input.pincode);

  const orMatchers: Record<string, unknown>[] = [];
  if (validGstin) orMatchers.push({ gstin: validGstin });
  if (validUdyam) orMatchers.push({ udyamNumber: validUdyam });
  orMatchers.push({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  let existing = await Business.findOne({ $or: orMatchers });

  // Geo-proximity match (<= 150m) with same normalized name if no ID matched
  if (
    !existing &&
    typeof input.latitude === "number" &&
    typeof input.longitude === "number" &&
    normState
  ) {
    const candidates = await Business.find({
      normalizedName,
      state: normState,
      latitude: { $exists: true },
      longitude: { $exists: true },
    }).limit(10);
    existing =
      candidates.find(
        (c) =>
          typeof c.latitude === "number" &&
          typeof c.longitude === "number" &&
          haversineDistanceMeters(
            input.latitude!,
            input.longitude!,
            c.latitude,
            c.longitude,
          ) <= 150,
      ) || null;
  }

  const fields = {
    businessName: input.businessName.trim(),
    normalizedName,
    category: input.category,
    subCategory: input.subCategory,
    ...(validGstin ? { gstin: validGstin } : {}),
    ...(validUdyam ? { udyamNumber: validUdyam } : {}),
    msmeCategory: input.msmeCategory,
    address: input.address,
    city: normCity,
    district: normDistrict,
    state: normState,
    pincode: normPin,
    ...(typeof input.latitude === "number" ? { latitude: input.latitude } : {}),
    ...(typeof input.longitude === "number" ? { longitude: input.longitude } : {}),
    ...(input.openingHours ? { openingHours: input.openingHours } : {}),
    ...(input.license ? { license: input.license } : {}),
    ...(input.attribution ? { attribution: input.attribution } : {}),
    ...(typeof input.sourceConfidence === "number"
      ? { sourceConfidence: input.sourceConfidence }
      : {}),
    ...(input.website
      ? { website: input.website, websiteStatus: "website_found" as const }
      : {}),
    lastSyncedAt: now,
    lastObservedAt: now,
    lastSourceCheckedAt: now,
  };

  const sourceRefEntry = {
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    sourceUrl: input.sourceUrl,
    license: input.license,
    attribution: input.attribution,
    observedAt: now,
  };

  if (existing) {
    Object.assign(existing, fields);
    existing.sourceIds = mergeSourceIds(
      (existing.sourceIds || []) as Array<Record<string, unknown>>,
      sourceRefEntry,
    ) as typeof existing.sourceIds;
    existing.lastSourceChangedAt = now;
    if (!existing.firstImportedAt) {
      existing.firstImportedAt = existing.discoveredAt || now;
    }
    if (!existing.firstObservedAt) {
      existing.firstObservedAt = existing.discoveredAt || now;
    }
    await existing.save();
    await upsertSourceSnapshot({
      source: input.source,
      sourceRecordId: input.sourceRecordId,
      entityType: "business",
      entityId: existing._id,
      payloadHash,
      rawPayload: input.rawPayload,
      sourceUpdatedAt: input.sourceUpdatedAt,
    });
    return { action: "updated", entityId: existing._id };
  }

  // Keep different branches separate, linking parentOrganisationId if same name + state
  const softCandidate = normState
    ? await Business.findOne({
        normalizedName,
        state: normState,
      }).select("_id")
    : null;

  const created = await Business.create({
    ...fields,
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    sourceIds: [sourceRefEntry],
    discoveredAt: now,
    firstObservedAt: now,
    firstImportedAt: now,
    lastSourceChangedAt: now,
    ...(softCandidate ? { parentOrganisationId: softCandidate._id } : {}),
  });

  await upsertSourceSnapshot({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    entityType: "business",
    entityId: created._id,
    payloadHash,
    rawPayload: input.rawPayload,
    sourceUpdatedAt: input.sourceUpdatedAt,
  });

  return {
    action: "added",
    entityId: created._id,
    ...(softCandidate ? { candidateDuplicateOf: softCandidate._id } : {}),
  };
}

/**
 * Authoritative-identifier-first deduplication for Colleges / Universities (AISHE Code -> source+sourceRecordId).
 */
export async function upsertCollegeRecord(
  input: CollegeIngestionInput,
): Promise<UpsertResult> {
  const now = new Date();
  const payloadHash = computePayloadHash(input.rawPayload);
  const normalizedName =
    normalizeOrganisationName(input.institutionName) ||
    input.institutionName.trim().toLowerCase();

  const validAishe = validateAISHECode(input.aisheCode)
    ? input.aisheCode!.trim().toUpperCase()
    : undefined;

  const existingSource = await SourceRecord.findOne({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  if (existingSource && existingSource.payloadHash === payloadHash) {
    await College.updateOne(
      { _id: existingSource.entityId },
      { $set: { lastSyncedAt: now, lastSourceCheckedAt: now } },
    );
    return { action: "skipped", entityId: existingSource.entityId };
  }

  const normState = normalizeIndianState(input.state);
  const normDistrict = normalizeIndianCityOrDistrict(input.district);
  const normCity = normalizeIndianCityOrDistrict(input.city);
  const normPin = normalizeIndianPincode(input.pincode);

  const orMatchers: Record<string, unknown>[] = [];
  if (validAishe) orMatchers.push({ aisheCode: validAishe });
  if (input.aicteId?.trim()) orMatchers.push({ aicteId: input.aicteId.trim() });
  orMatchers.push({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
  });

  let existing = await College.findOne({ $or: orMatchers });
  if (!existing && normState && (normDistrict || normCity)) {
    const loc = normDistrict || normCity;
    existing = await College.findOne({
      normalizedName,
      state: normState,
      $or: [{ district: loc }, { city: loc }],
    });
  }

  const fields = {
    institutionName: input.institutionName.trim(),
    normalizedName,
    institutionType: input.institutionType,
    ...(validAishe ? { aisheCode: validAishe } : {}),
    ...(input.aicteId ? { aicteId: input.aicteId } : {}),
    ...(input.ugcRecognized !== undefined
      ? { ugcRecognized: input.ugcRecognized }
      : {}),
    ...(input.ugcReference ? { ugcReference: input.ugcReference } : {}),
    ...(input.affiliatedUniversity
      ? { affiliatedUniversity: input.affiliatedUniversity }
      : {}),
    ...(input.managementType ? { managementType: input.managementType } : {}),
    ...(input.approvalStatus ? { approvalStatus: input.approvalStatus } : {}),
    ...(input.recognitionStatus
      ? { recognitionStatus: input.recognitionStatus }
      : {}),
    ...(input.academicYear ? { academicYear: input.academicYear } : {}),
    ...(typeof input.nirfRank === "number" ? { nirfRank: input.nirfRank } : {}),
    ...(input.nirfCategory ? { nirfCategory: input.nirfCategory } : {}),
    address: input.address,
    city: normCity,
    district: normDistrict,
    state: normState,
    pincode: normPin,
    ...(typeof input.latitude === "number" ? { latitude: input.latitude } : {}),
    ...(typeof input.longitude === "number" ? { longitude: input.longitude } : {}),
    ...(input.license ? { license: input.license } : {}),
    ...(input.attribution ? { attribution: input.attribution } : {}),
    ...(typeof input.sourceConfidence === "number"
      ? { sourceConfidence: input.sourceConfidence }
      : {}),
    ...(input.website
      ? { website: input.website, websiteStatus: "website_found" as const }
      : {}),
    lastSyncedAt: now,
    lastObservedAt: now,
    lastSourceCheckedAt: now,
  };

  const sourceRefEntry = {
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    sourceUrl: input.sourceUrl,
    license: input.license,
    attribution: input.attribution,
    observedAt: now,
  };

  if (existing) {
    Object.assign(existing, fields);
    existing.sourceIds = mergeSourceIds(
      (existing.sourceIds || []) as Array<Record<string, unknown>>,
      sourceRefEntry,
    ) as typeof existing.sourceIds;
    existing.lastSourceChangedAt = now;
    if (!existing.firstImportedAt) {
      existing.firstImportedAt = existing.discoveredAt || now;
    }
    if (!existing.firstObservedAt) {
      existing.firstObservedAt = existing.discoveredAt || now;
    }
    await existing.save();
    await upsertSourceSnapshot({
      source: input.source,
      sourceRecordId: input.sourceRecordId,
      entityType: "college",
      entityId: existing._id,
      payloadHash,
      rawPayload: input.rawPayload,
      sourceUpdatedAt: input.sourceUpdatedAt,
    });
    return { action: "updated", entityId: existing._id };
  }

  const softCandidate = normState
    ? await College.findOne({
        normalizedName,
        state: normState,
      }).select("_id")
    : null;

  const created = await College.create({
    ...fields,
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    sourceIds: [sourceRefEntry],
    discoveredAt: now,
    firstObservedAt: now,
    firstImportedAt: now,
    lastSourceChangedAt: now,
    ...(softCandidate ? { parentOrganisationId: softCandidate._id } : {}),
  });

  await upsertSourceSnapshot({
    source: input.source,
    sourceRecordId: input.sourceRecordId,
    entityType: "college",
    entityId: created._id,
    payloadHash,
    rawPayload: input.rawPayload,
    sourceUpdatedAt: input.sourceUpdatedAt,
  });

  return {
    action: "added",
    entityId: created._id,
    ...(softCandidate ? { candidateDuplicateOf: softCandidate._id } : {}),
  };
}
