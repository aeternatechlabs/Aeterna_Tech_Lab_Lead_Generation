import mongoose, { Schema, type InferSchemaType } from "mongoose";

const projectOpportunitySchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 240 },
    normalizedTitle: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, required: true, trim: true, maxlength: 20000 },
    opportunityType: { type: String, enum: ["marketplace_project", "business_prospect"], required: true },
    source: { type: String, enum: ["admin_manual", "project_url", "authorized_csv", "public_business_info", "synthetic_test"], required: true },
    sourceName: { type: String, trim: true },
    sourceUrl: { type: String, trim: true, maxlength: 2048 },
    sourceRecordId: { type: String, trim: true },
    deduplicationKey: { type: String, required: true, unique: true, trim: true },
    clientName: { type: String, trim: true, maxlength: 180 },
    clientWebsite: { type: String, trim: true, maxlength: 2048 },
    industry: { type: String, trim: true },
    category: { type: String, trim: true, required: true },
    technologies: [{ type: String, trim: true }],
    requiredSkills: [{ type: String, trim: true }],
    scope: { type: String, trim: true, maxlength: 12000 },
    budget: { min: { type: Number, min: 0 }, max: { type: Number, min: 0 }, currency: { type: String, default: "INR", trim: true }, period: { type: String, enum: ["fixed", "hourly", "monthly", "unknown"], default: "unknown" } },
    location: { type: String, trim: true },
    postedAt: { type: Date },
    deadlineAt: { type: Date },
    permissionStatus: { type: String, enum: ["authorized", "review_required", "synthetic_test"], default: "review_required" },
    permissionEvidence: { type: String, trim: true, maxlength: 2000 },
    isTestData: { type: Boolean, default: false },
    reviewStatus: { type: String, enum: ["pending", "qualified", "rejected"], default: "pending" },
    reviewNote: { type: String, trim: true, maxlength: 2000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    reviewedAt: { type: Date },
    salesStage: { type: String, enum: ["new", "contacted", "meeting", "proposal", "won", "lost"], default: "new" },
    salesOwner: { type: Schema.Types.ObjectId, ref: "Admin" },
    nextFollowUpAt: { type: Date },
    salesNotes: { type: String, trim: true, maxlength: 5000 },
    relevanceScore: { type: Number, min: 0, max: 100, default: 0 },
    scoreBreakdown: [{ factor: String, points: Number, maxPoints: Number, reason: String }],
    scoreVersion: { type: Number, default: 1 },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    lastCollectedAt: { type: Date },
  },
  { timestamps: true },
);

projectOpportunitySchema.index({ reviewStatus: 1, relevanceScore: -1, createdAt: -1 });
projectOpportunitySchema.index({ salesStage: 1, nextFollowUpAt: 1 });
projectOpportunitySchema.index({ opportunityType: 1, category: 1, technologies: 1 });
projectOpportunitySchema.index({ title: "text", description: "text", category: "text", technologies: "text" });

export type ProjectOpportunityDocument = InferSchemaType<typeof projectOpportunitySchema>;
export const ProjectOpportunity = mongoose.models.ProjectOpportunity || mongoose.model("ProjectOpportunity", projectOpportunitySchema);