import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { crmLeadSchemaFields, provenanceSchemaFields } from "./sharedFields";

const collegeSchema = new Schema(
  {
    institutionName: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    institutionType: {
      type: String,
      required: true,
      trim: true,
    },
    aisheCode: { type: String, trim: true, uppercase: true },
    aicteId: { type: String, trim: true },
    ugcRecognized: { type: Boolean, default: false },
    ugcReference: { type: String, trim: true },
    affiliatedUniversity: { type: String, trim: true },
    managementType: { type: String, trim: true },
    approvalStatus: { type: String, trim: true },
    recognitionStatus: { type: String, trim: true },
    academicYear: { type: String, trim: true },
    nirfRank: { type: Number },
    nirfCategory: { type: String, trim: true },
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    latitude: { type: Number },
    longitude: { type: Number },
    ...crmLeadSchemaFields,
    ...provenanceSchemaFields,
  },
  { timestamps: true },
);

collegeSchema.index({ aisheCode: 1 }, { unique: true, sparse: true });
collegeSchema.index({ source: 1, sourceRecordId: 1 }, { unique: true });
collegeSchema.index({ state: 1, district: 1, institutionType: 1 });
collegeSchema.index({ normalizedName: 1, state: 1 });
collegeSchema.index({
  crmStage: 1,
  enrichmentOutcome: 1,
  nextEligibleAt: 1,
  discoveredAt: -1,
});
collegeSchema.index({ institutionName: "text", affiliatedUniversity: "text" });

export type CollegeDocument = InferSchemaType<typeof collegeSchema>;

export const College =
  mongoose.models.College || mongoose.model("College", collegeSchema);
