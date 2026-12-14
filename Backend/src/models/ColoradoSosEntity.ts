import mongoose, { Schema, type InferSchemaType } from "mongoose";

const coloradoSosEntitySchema = new Schema(
  {
    entityId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    entityName: { type: String, required: true, trim: true },
    entityStatus: { type: String, trim: true, default: "Good Standing" },
    entityType: { type: String, trim: true },
    entityFormDate: { type: Date },
    principalAddress: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    zipCode: { type: String, trim: true },
    country: { type: String, trim: true },
    agentName: { type: String, trim: true },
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

coloradoSosEntitySchema.index({ createdAt: -1, leadScore: -1 });
coloradoSosEntitySchema.index({ enrichmentOutcome: 1, createdAt: -1 });
coloradoSosEntitySchema.index({ city: 1, state: 1 });
coloradoSosEntitySchema.index({ entityName: "text", entityId: "text" });

export type ColoradoSosEntityDocument = InferSchemaType<
  typeof coloradoSosEntitySchema
>;

export const ColoradoSosEntity =
  mongoose.models.ColoradoSosEntity ||
  mongoose.model("ColoradoSosEntity", coloradoSosEntitySchema);
