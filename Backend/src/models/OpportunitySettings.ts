import mongoose, { Schema, type InferSchemaType } from "mongoose";

const opportunitySettingsSchema = new Schema({
  key: { type: String, required: true, unique: true, default: "aeterna_capabilities" },
  companyName: { type: String, default: "Aeterna Tech Labs" },
  capabilities: [{ name: { type: String, required: true }, technologies: [{ type: String, trim: true }], keywords: [{ type: String, trim: true }] }],
  preferredCategories: [{ type: String, trim: true }],
  preferredProjectTypes: [{ type: String, trim: true }],
  minimumBudget: { type: Number, min: 0, default: 0 },
  targetBudget: { type: Number, min: 0, default: 0 },
  maximumTeamSize: { type: Number, min: 1, default: 10 },
  scopeKeywords: [{ type: String, trim: true }],
  excludedKeywords: [{ type: String, trim: true }],
  updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
}, { timestamps: true });

export type OpportunitySettingsDocument = InferSchemaType<typeof opportunitySettingsSchema>;
export const OpportunitySettings = mongoose.models.OpportunitySettings || mongoose.model("OpportunitySettings", opportunitySettingsSchema);