import mongoose, { Schema, type InferSchemaType } from "mongoose";

const stateSyncStatusSchema = new Schema(
  {
    sourceCode: { type: String, required: true, trim: true },
    stateCode: { type: String, required: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    apiFilterValue: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "running", "completed", "partial", "failed", "no_data"],
      default: "pending",
    },
    httpStatus: { type: Number },
    apiMessage: { type: String },
    totalAvailable: { type: Number, default: 0 },
    recordsReturned: { type: Number, default: 0 },
    recordsImported: { type: Number, default: 0 },
    recordsUpdated: { type: Number, default: 0 },
    recordsSkipped: { type: Number, default: 0 },
    recordsFailed: { type: Number, default: 0 },
    lastOffset: { type: Number, default: 0 },
    durationMs: { type: Number },
    lastAttemptedAt: { type: Date },
    lastSuccessAt: { type: Date },
    lastError: { type: String },
  },
  { timestamps: true },
);

stateSyncStatusSchema.index({ sourceCode: 1, stateCode: 1 }, { unique: true });
stateSyncStatusSchema.index({ sourceCode: 1, status: 1 });

export type StateSyncStatusDocument = InferSchemaType<
  typeof stateSyncStatusSchema
>;

export const StateSyncStatus =
  mongoose.models.StateSyncStatus ||
  mongoose.model("StateSyncStatus", stateSyncStatusSchema);
