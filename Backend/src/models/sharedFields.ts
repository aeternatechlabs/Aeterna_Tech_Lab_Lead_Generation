import { Schema } from "mongoose";

export const scoreBreakdownItemSchema = new Schema(
  {
    factor: { type: String, required: true },
    points: { type: Number, required: true },
    maxPoints: { type: Number, required: true },
    reason: { type: String, required: true },
  },
  { _id: false },
);

export const sourceIdRefSchema = new Schema(
  {
    source: { type: String, required: true, trim: true },
    sourceRecordId: { type: String, required: true, trim: true },
    sourceUrl: { type: String, trim: true },
    license: { type: String, trim: true },
    attribution: { type: String, trim: true },
    observedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

export const provenanceSchemaFields = {
  source: { type: String, required: true, trim: true },
  sourceRecordId: { type: String, required: true, trim: true },
  sourceIds: { type: [sourceIdRefSchema], default: [] },
  sourceConfidence: { type: Number, min: 0, max: 1, default: 0.7 },
  parentOrganisationId: { type: Schema.Types.ObjectId },
  license: { type: String, trim: true },
  attribution: { type: String, trim: true },
  discoveredAt: { type: Date, required: true, default: Date.now },
  firstObservedAt: { type: Date, default: Date.now },
  lastObservedAt: { type: Date, default: Date.now },
  firstImportedAt: { type: Date, default: Date.now },
  lastSyncedAt: { type: Date, required: true, default: Date.now },
  lastSourceCheckedAt: { type: Date },
  lastSourceChangedAt: { type: Date },
  lastVerifiedAt: { type: Date },
  verificationStatus: {
    type: String,
    enum: ["unverified", "pending_review", "verified", "stale", "archived"],
    default: "unverified",
  },
};

export const crmLeadSchemaFields = {
  website: { type: String, trim: true },
  websiteStatus: {
    type: String,
    enum: [
      "website_found",
      "no_website_found",
      "unverified",
      "website_needs_improvement",
      "social_only",
      "website_inactive",
      "website_outdated",
    ],
    default: "unverified",
  },
  websiteVerified: { type: Boolean, default: false },
  websiteConfidence: { type: Number, min: 0, max: 1 },
  websiteVerificationEvidence: { type: String, trim: true },
  digitalOpportunityScore: { type: Number, default: 0, min: 0, max: 100 },
  digitalOpportunityReasons: { type: [String], default: [] },
  leadScore: { type: Number, default: 0, min: 0, max: 100 },
  scoreBreakdown: { type: [scoreBreakdownItemSchema], default: [] },
  crmStage: {
    type: String,
    enum: [
      "new",
      "enriched",
      "qualified",
      "contacted",
      "converted",
      "suppressed",
    ],
    default: "new",
  },
  assignedTo: { type: Schema.Types.ObjectId, ref: "Admin" },
  candidateDuplicateOf: { type: Schema.Types.ObjectId },
  enrichmentOutcome: {
    type: String,
    enum: [
      "pending",
      "in_progress",
      "completed_with_contacts",
      "completed_website_only",
      "completed_no_contacts",
      "failed_provider",
      "failed_extraction",
    ],
    default: "pending",
  },
  lastEnrichedAt: { type: Date },
  nextEligibleAt: { type: Date },
  enrichmentLeaseUntil: { type: Date },
  enrichmentGeneration: { type: Number, default: 1 },
  enrichmentAttemptCount: { type: Number, default: 0 },
  lastEnrichmentError: { type: String, trim: true },
  emailEnrichmentStatus: {
    type: String,
    enum: [
      "pending",
      "searching_tavily",
      "searching_hunter",
      "email_found",
      "email_not_found",
      "failed",
    ],
    default: "pending",
  },
  emailEnrichmentSource: {
    type: String,
    enum: ["tavily", "hunter", "none", "official_website", null],
    default: null,
  },
  lastEmailEnrichedAt: { type: Date },
  gstDetails: {
    type: {
      gstin: { type: String, trim: true, uppercase: true },
      legalName: { type: String, trim: true },
      tradeName: { type: String, trim: true },
      registrationStatus: { type: String, trim: true },
      registrationDate: { type: Date },
      principalAddress: { type: String, trim: true },
      constitution: { type: String, trim: true },
      taxpayerType: { type: String, trim: true },
      lastVerifiedAt: { type: Date },
      source: { type: String, trim: true },
    },
    _id: false,
  },
};
