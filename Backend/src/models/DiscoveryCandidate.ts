import mongoose, { Schema, type InferSchemaType } from "mongoose";

const discoveryCandidateSchema = new Schema(
  {
    query: { type: String, required: true, trim: true, maxlength: 500 },
    queryHash: { type: String, required: true, index: true },
    provider: { type: String, required: true, trim: true },
    title: { type: String, trim: true, maxlength: 500 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    domain: { type: String, required: true, trim: true, lowercase: true },
    snippet: { type: String, trim: true, maxlength: 5000 },
    retrievedAt: { type: Date, required: true, default: Date.now },
    confidence: { type: Number, min: 0, max: 1 },
    isPickedWebsite: { type: Boolean, default: false },
    reviewStatus: {
      type: String,
      enum: ["pending", "approved", "rejected", "imported"],
      default: "pending",
      index: true,
    },
    reviewedAt: { type: Date },
    reviewNote: { type: String, trim: true, maxlength: 1000 },
    importedEntityType: {
      type: String,
      enum: ["company", "business", "college"],
    },
    importedEntityId: { type: Schema.Types.ObjectId },
    rawEvidence: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

discoveryCandidateSchema.index(
  { queryHash: 1, provider: 1, url: 1 },
  { unique: true },
);
discoveryCandidateSchema.index({ reviewStatus: 1, createdAt: -1 });
discoveryCandidateSchema.index({ domain: 1, createdAt: -1 });

export type DiscoveryCandidateDocument =
  InferSchemaType<typeof discoveryCandidateSchema>;

export const DiscoveryCandidate =
  mongoose.models.DiscoveryCandidate ||
  mongoose.model("DiscoveryCandidate", discoveryCandidateSchema);
