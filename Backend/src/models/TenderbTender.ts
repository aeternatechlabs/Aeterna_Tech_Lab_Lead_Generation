import mongoose, { Schema, type InferSchemaType } from "mongoose";

const tenderbTenderSchema = new Schema(
  {
    sourceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    source: { type: String, trim: true },
    country: { type: String, trim: true },
    buyer: { type: String, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    summary: { type: String, trim: true },
    noticeType: { type: String, trim: true, default: "ACTIVE" },
    nature: { type: String, trim: true },
    cpv: { type: String, trim: true },
    valueAmount: { type: String, trim: true },
    valueCurrency: { type: String, trim: true },
    postedDate: { type: Date },
    deadline: { type: Date },
    sourceUrl: { type: String, trim: true },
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
    rawPayload: { type: Schema.Types.Mixed, default: null },
    lastSyncedAt: { type: Date, default: Date.now },
    lastEnrichedAt: { type: Date },
  },
  { timestamps: true },
);

tenderbTenderSchema.index({ createdAt: -1, leadScore: -1 });
tenderbTenderSchema.index({ enrichmentOutcome: 1, createdAt: -1 });
tenderbTenderSchema.index({ country: 1, nature: 1 });
tenderbTenderSchema.index({ title: "text", buyer: "text", sourceId: "text" });

export type TenderbTenderDocument = InferSchemaType<typeof tenderbTenderSchema>;

export const TenderbTender =
  mongoose.models.TenderbTender ||
  mongoose.model("TenderbTender", tenderbTenderSchema);
