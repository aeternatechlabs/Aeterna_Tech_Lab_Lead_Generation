import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { crmLeadSchemaFields, provenanceSchemaFields } from "./sharedFields";

const companySchema = new Schema(
  {
    legalName: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    cin: { type: String, trim: true, uppercase: true },
    llpin: { type: String, trim: true, uppercase: true },
    gstin: { type: String, trim: true, uppercase: true },
    companyClass: { type: String, trim: true },
    category: { type: String, trim: true },
    subCategory: { type: String, trim: true },
    rocCode: { type: String, trim: true },
    authorizedCapital: { type: Number },
    paidUpCapital: { type: Number },
    incorporationDate: { type: Date },
    companyStatus: { type: String, trim: true },
    listingStatus: { type: String, trim: true },
    nicCode: { type: String, trim: true },
    industrialClassification: { type: String, trim: true },
    registeredAddress: { type: String, trim: true },
    state: { type: String, trim: true },
    city: { type: String, trim: true },
    pincode: { type: String, trim: true },
    ...crmLeadSchemaFields,
    ...provenanceSchemaFields,
  },
  { timestamps: true },
);

companySchema.index({ cin: 1 }, { unique: true, sparse: true });
companySchema.index({ llpin: 1 }, { unique: true, sparse: true });
companySchema.index({ source: 1, sourceRecordId: 1 }, { unique: true });
companySchema.index({ state: 1, companyStatus: 1, incorporationDate: -1 });
companySchema.index({ normalizedName: 1, state: 1 });
companySchema.index({ leadScore: -1, crmStage: 1 });
companySchema.index({
  crmStage: 1,
  enrichmentOutcome: 1,
  nextEligibleAt: 1,
  discoveredAt: -1,
});
companySchema.index({ legalName: "text", industrialClassification: "text" });

export type CompanyDocument = InferSchemaType<typeof companySchema>;

export const Company =
  mongoose.models.Company || mongoose.model("Company", companySchema);
