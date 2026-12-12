import mongoose, { Schema, type InferSchemaType } from "mongoose";

const companiesHouseCompanySchema = new Schema(
  {
    companyNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    companyName: { type: String, required: true, trim: true },
    companyStatus: { type: String, trim: true, default: "active" },
    companyType: { type: String, trim: true },
    dateOfCreation: { type: Date },
    registeredAddress: { type: String, trim: true },
    locality: { type: String, trim: true },
    region: { type: String, trim: true },
    postalCode: { type: String, trim: true },
    sicCodes: { type: [String], default: [] },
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

companiesHouseCompanySchema.index({ createdAt: -1, leadScore: -1 });
companiesHouseCompanySchema.index({ enrichmentOutcome: 1, createdAt: -1 });
companiesHouseCompanySchema.index({ region: 1, locality: 1 });
companiesHouseCompanySchema.index({ companyName: "text", companyNumber: "text" });

export type CompaniesHouseCompanyDocument = InferSchemaType<
  typeof companiesHouseCompanySchema
>;

export const CompaniesHouseCompany =
  mongoose.models.CompaniesHouseCompany ||
  mongoose.model("CompaniesHouseCompany", companiesHouseCompanySchema);
