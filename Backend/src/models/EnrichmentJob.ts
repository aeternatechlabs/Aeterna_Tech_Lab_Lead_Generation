import mongoose, { Schema, type InferSchemaType } from "mongoose";

const enrichmentJobSchema = new Schema(
  {
    entityType: {
      type: String,
      enum: ["company", "business", "college"],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    provider: { type: String, required: true, trim: true },
    jobType: {
      type: String,
      enum: ["website_discovery", "contact_enrichment", "verification"],
      required: true,
    },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed", "skipped"],
      default: "queued",
    },
    outcome: {
      type: String,
      enum: [
        "completed_with_contacts",
        "completed_website_only",
        "completed_no_contacts",
        "failed_provider",
        "failed_extraction",
        "requires_manual_review",
      ],
    },
    attempts: { type: Number, default: 0 },
    correlationId: { type: String, trim: true },
    httpStatus: { type: Number },
    lastError: { type: String },
    creditsUsed: { type: Number, default: 0 },
    durationMs: { type: Number },
    metrics: { type: Schema.Types.Mixed },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

enrichmentJobSchema.index({ entityType: 1, entityId: 1, jobType: 1 });
enrichmentJobSchema.index({ status: 1, createdAt: -1 });

export type EnrichmentJobDocument = InferSchemaType<typeof enrichmentJobSchema>;

export const EnrichmentJob =
  mongoose.models.EnrichmentJob ||
  mongoose.model("EnrichmentJob", enrichmentJobSchema);
