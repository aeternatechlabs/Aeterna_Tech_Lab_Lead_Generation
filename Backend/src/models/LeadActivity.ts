import mongoose, { Schema, type InferSchemaType } from "mongoose";

const leadActivitySchema = new Schema(
  {
    entityType: {
      type: String,
      enum: ["company", "business", "college"],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    activityType: {
      type: String,
      enum: ["note", "stage_change", "assignment", "call", "email", "enrichment"],
      required: true,
    },
    summary: { type: String, required: true, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: "Admin" },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

leadActivitySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

export type LeadActivityDocument = InferSchemaType<typeof leadActivitySchema>;

export const LeadActivity =
  mongoose.models.LeadActivity ||
  mongoose.model("LeadActivity", leadActivitySchema);
