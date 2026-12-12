import mongoose, { Schema, type InferSchemaType } from "mongoose";

const samGovEntitySchema = new Schema(
  {
    ueiSAM: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    cageCode: { type: String, trim: true },
    legalBusinessName: { type: String, required: true, trim: true },
    dbaName: { type: String, trim: true },
    registrationStatus: { type: String, trim: true, default: "Active" },
    registrationDate: { type: Date },
    registrationExpirationDate: { type: Date },
    physicalAddress: { type: String, trim: true },
    city: { type: String, trim: true },
    stateOrProvince: { type: String, trim: true },
    zipCode: { type: String, trim: true },
    countryCode: { type: String, trim: true },
    pocName: { type: String, trim: true },
    pocTitle: { type: String, trim: true },
    website: { type: String, trim: true },
    websiteVerified: { type: Boolean, default: false },
    websiteStatus: { type: String, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true },
    contactSource: { type: String, trim: true },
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
    leadScore: { type: Number, min: 0, max: 100, default: 0 },
    crmStage: { type: String, trim: true, default: "new" },
    notes: { type: String, trim: true },
    sourceUrl: { type: String, trim: true },
    rawPayload: { type: Schema.Types.Mixed, default: null },
    lastSyncedAt: { type: Date, default: Date.now },
    lastEnrichedAt: { type: Date },
  },
  { timestamps: true },
);

samGovEntitySchema.index({ createdAt: -1, leadScore: -1 });
samGovEntitySchema.index({ enrichmentOutcome: 1, createdAt: -1 });
samGovEntitySchema.index({ stateOrProvince: 1, city: 1 });
samGovEntitySchema.index({ legalBusinessName: "text", ueiSAM: "text" });

export type SamGovEntityDocument = InferSchemaType<typeof samGovEntitySchema>;

export const SamGovEntity =
  mongoose.models.SamGovEntity ||
  mongoose.model("SamGovEntity", samGovEntitySchema);
