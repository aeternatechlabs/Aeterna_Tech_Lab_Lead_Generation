import mongoose, { Schema } from "mongoose";

const kpppConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    paused: { type: Boolean, default: false },
    connectionStatus: {
      type: String,
      enum: ["connected", "paused", "error", "idle"],
      default: "idle",
    },
    lastSuccessfulSyncAt: { type: Date, default: null },
    lastAttemptedSyncAt: { type: Date, default: null },
    nextScheduledSyncAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    requestDelayMs: { type: Number, min: 100, max: 10000, default: 300 },
    maxPagesPerSync: { type: Number, min: 1, max: 100, default: 5 },
    pageSize: { type: Number, min: 5, max: 100, default: 50 },
    schedules: {
      newTendersMinutes: { type: Number, min: 5, max: 10080, default: 30 },
      deadlineChangesMinutes: { type: Number, min: 15, max: 10080, default: 60 },
      statusChangesMinutes: { type: Number, min: 30, max: 10080, default: 360 },
      historicalDailyMinutes: { type: Number, min: 60, max: 10080, default: 1440 },
      reconciliationWeeklyMinutes: {
        type: Number,
        min: 1440,
        max: 43200,
        default: 10080,
      },
    },
    scoringWeights: {
      valueWeight: { type: Number, min: 0, max: 100, default: 35 },
      deadlineWeight: { type: Number, min: 0, max: 100, default: 25 },
      categoryWeight: { type: Number, min: 0, max: 100, default: 20 },
      completenessWeight: { type: Number, min: 0, max: 100, default: 20 },
    },
    checkpoints: {
      Works: { lastTotal: { type: Number, default: 0 }, lastSyncedAt: { type: Date, default: null } },
      Goods: { lastTotal: { type: Number, default: 0 }, lastSyncedAt: { type: Date, default: null } },
      Services: { lastTotal: { type: Number, default: 0 }, lastSyncedAt: { type: Date, default: null } },
    },
  },
  { timestamps: true },
);

export const KpppConfig =
  mongoose.models.KpppConfig || mongoose.model("KpppConfig", kpppConfigSchema);
