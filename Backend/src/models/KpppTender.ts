import mongoose, { Schema, type InferSchemaType } from "mongoose";

export type KpppCategory = "Works" | "Goods" | "Services";
export type KpppStatusLabel =
  | "Live"
  | "Closing Soon"
  | "Closed"
  | "Awarded"
  | "Cancelled"
  | "Other";

const kpppActivitySchema = new Schema(
  {
    action: { type: String, required: true, trim: true },
    note: { type: String, trim: true, default: "" },
    actorName: { type: String, trim: true, default: "Admin" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const kpppScoreFactorSchema = new Schema(
  {
    factor: { type: String, required: true },
    points: { type: Number, required: true },
    maxPoints: { type: Number, required: true },
    reason: { type: String, required: true },
  },
  { _id: false },
);

const kpppTenderSchema = new Schema(
  {
    // Stable KPPP identifiers
    tenderId: { type: String, required: true, trim: true },
    nitId: { type: String, trim: true, default: null },
    tenderReferenceNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: null },
    department: { type: String, trim: true, default: null },
    deptId: { type: String, trim: true, default: null },
    organisation: { type: String, trim: true, default: null },
    tenderCategory: {
      type: String,
      enum: ["Works", "Goods", "Services"],
      required: true,
    },
    workCategoryName: { type: String, trim: true, default: null },
    tenderType: { type: String, trim: true, default: null },
    invitingStrategy: { type: String, trim: true, default: null },

    // Source status & normalised status label
    sourceStatus: { type: String, required: true, trim: true },
    sourceStatusText: { type: String, trim: true, default: null },
    statusLabel: {
      type: String,
      enum: ["Live", "Closing Soon", "Closed", "Awarded", "Cancelled", "Other"],
      default: "Live",
    },

    // Financials (preserve null when absent)
    tenderValue: { type: Number, default: null },
    emdAmount: { type: Number, default: null },
    tenderFee: { type: Number, default: null },

    // Dates
    publishedDate: { type: Date, default: null },
    submissionStartDate: { type: Date, default: null },
    submissionDeadline: { type: Date, default: null },
    openingDate: { type: Date, default: null },

    // Location
    location: { type: String, trim: true, default: null },
    locationId: { type: String, trim: true, default: null },
    district: { type: String, trim: true, default: null },
    state: { type: String, trim: true, default: "Karnataka" },

    // Contact (never fabricate; preserve null when missing)
    contactPerson: { type: String, trim: true, default: null },
    contactEmail: { type: String, trim: true, default: null },
    contactPhone: { type: String, trim: true, default: null },

    // Links & documents
    tenderDocumentUrl: { type: String, trim: true, default: null },
    originalTenderUrl: { type: String, trim: true, default: null },

    // Award / Contract metadata if available
    awardInfo: { type: Schema.Types.Mixed, default: null },
    contractInfo: { type: Schema.Types.Mixed, default: null },

    // Provenance & Sync tracking
    sourceName: {
      type: String,
      trim: true,
      default: "Karnataka Public Procurement Portal (KPPP)",
    },
    importOrigin: {
      type: String,
      enum: ["kppp_api", "kppp_csv", "synthetic_test"],
      default: "kppp_api",
    },
    permissionStatus: {
      type: String,
      enum: ["authorized", "review_required", "synthetic_test"],
      default: "authorized",
    },
    isTestData: { type: Boolean, default: false },
    lastSourceUpdateAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: Date.now },
    sourcePayloadHash: { type: String, trim: true, default: null },

    // Lead Funnel & Scoring (kept separate from source data)
    leadScore: { type: Number, min: 0, max: 100, default: 0 },
    scoreBreakdown: { type: [kpppScoreFactorSchema], default: [] },
    savedAsLead: { type: Boolean, default: false },
    linkedOpportunityId: {
      type: Schema.Types.ObjectId,
      ref: "ProjectOpportunity",
      default: null,
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    assignedToName: { type: String, trim: true, default: null },
    reviewStatus: {
      type: String,
      enum: ["pending", "reviewed", "qualified", "rejected"],
      default: "pending",
    },
    salesStage: {
      type: String,
      enum: ["new", "contacted", "qualified", "rejected"],
      default: "new",
    },
    followUpDate: { type: Date, default: null },
    internalNotes: { type: String, trim: true, default: "" },
    activityHistory: { type: [kpppActivitySchema], default: [] },
  },
  { timestamps: true },
);

kpppTenderSchema.index({ tenderCategory: 1, tenderId: 1 }, { unique: true });
kpppTenderSchema.index({ tenderReferenceNumber: 1 });
kpppTenderSchema.index({ statusLabel: 1, submissionDeadline: 1 });
kpppTenderSchema.index({ department: 1, district: 1 });
kpppTenderSchema.index({ publishedDate: -1, leadScore: -1 });
kpppTenderSchema.index({ assignedTo: 1, salesStage: 1 });

export type KpppTenderDocument = InferSchemaType<typeof kpppTenderSchema>;
export const KpppTender =
  mongoose.models.KpppTender || mongoose.model("KpppTender", kpppTenderSchema);
