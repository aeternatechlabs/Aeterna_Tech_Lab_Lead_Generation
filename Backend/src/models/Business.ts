import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { crmLeadSchemaFields, provenanceSchemaFields } from "./sharedFields";

const businessSchema = new Schema(
  {
    businessName: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    category: { type: String, required: true, trim: true },
    subCategory: { type: String, trim: true },
    gstin: { type: String, trim: true, uppercase: true },
    udyamNumber: { type: String, trim: true, uppercase: true },
    msmeCategory: {
      type: String,
      enum: ["Micro", "Small", "Medium"],
    },
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    latitude: { type: Number },
    longitude: { type: Number },
    openingHours: { type: String, trim: true },
    ...crmLeadSchemaFields,
    ...provenanceSchemaFields,
  },
  { timestamps: true },
);

businessSchema.index({ gstin: 1 }, { unique: true, sparse: true });
businessSchema.index({ udyamNumber: 1 }, { unique: true, sparse: true });
businessSchema.index({ source: 1, sourceRecordId: 1 }, { unique: true });
businessSchema.index({ state: 1, city: 1, category: 1 });
businessSchema.index({ normalizedName: 1, state: 1 });
businessSchema.index({ leadScore: -1, crmStage: 1 });
businessSchema.index({
  crmStage: 1,
  enrichmentOutcome: 1,
  nextEligibleAt: 1,
  discoveredAt: -1,
});
businessSchema.index({ businessName: "text", category: "text" });

export type BusinessDocument = InferSchemaType<typeof businessSchema>;

export const Business =
  mongoose.models.Business || mongoose.model("Business", businessSchema);
