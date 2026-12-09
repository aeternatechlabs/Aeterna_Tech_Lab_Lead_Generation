import mongoose, { Schema, type InferSchemaType } from "mongoose";

const syncJobSchema = new Schema(
  {
    sourceCode: { type: String, required: true, trim: true },
    queueName: { type: String, required: true, trim: true },
    bullJobId: { type: String, trim: true },
    triggerType: {
      type: String,
      enum: ["scheduled", "manual"],
      required: true,
    },
    triggeredBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "partial", "failed"],
      default: "queued",
    },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date },
    durationMs: { type: Number },
    counts: {
      fetched: { type: Number, default: 0 },
      added: { type: Number, default: 0 },
      updated: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    errorSummary: { type: String },
    cursorState: {
      offset: { type: Number },
      lastSyncedId: { type: String },
      lastSyncedDate: { type: String },
    },
  },
  { timestamps: true },
);

syncJobSchema.index({ sourceCode: 1, startedAt: -1 });
syncJobSchema.index({ status: 1, startedAt: -1 });

export type SyncJobDocument = InferSchemaType<typeof syncJobSchema>;

export const SyncJob =
  mongoose.models.SyncJob || mongoose.model("SyncJob", syncJobSchema);
