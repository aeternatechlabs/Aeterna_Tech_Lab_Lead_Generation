import mongoose, { Schema, type InferSchemaType } from "mongoose";

const manualLeadSchema = new Schema(
  {
    companyName: { type: String, required: true, trim: true },
    contactName: { type: String, trim: true },
    registrationNumber: { type: String, trim: true },
    location: { type: String, trim: true },
    industry: { type: String, trim: true },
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
    source: {
      type: String,
      enum: ["manual_form", "manual_csv"],
      default: "manual_form",
    },
    createdBy: { type: String, trim: true },
    lastEnrichedAt: { type: Date },
  },
  { timestamps: true },
);

manualLeadSchema.index({ createdAt: -1, leadScore: -1 });
manualLeadSchema.index({ enrichmentOutcome: 1, createdAt: -1 });
manualLeadSchema.index({ companyName: 1, contactEmail: 1 });
manualLeadSchema.index({ location: 1 });

export type ManualLeadDocument = InferSchemaType<typeof manualLeadSchema>;

export const ManualLead =
  mongoose.models.ManualLead ||
  mongoose.model("ManualLead", manualLeadSchema);
