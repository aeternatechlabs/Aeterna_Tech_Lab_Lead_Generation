import mongoose, { Schema, type InferSchemaType } from "mongoose";

const sourceSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "company_registry",
        "local_business",
        "education",
        "gst_msme",
        "enrichment",
      ],
      required: true,
    },
    isEnabled: { type: Boolean, default: true },
    configurationStatus: {
      type: String,
      enum: [
        "configured",
        "credentials_required",
        "permission_required",
        "manual_csv_only",
        "mock_dev_only",
        "storage_restricted",
        "single_lookup_only",
        "integration_pending",
      ],
      default: "credentials_required",
    },
    truthfulCadence: {
      type: String,
      enum: [
        "monthly_snapshot",
        "daily_sync",
        "annual_cycle",
        "on_demand",
        "manual_import",
      ],
      required: true,
    },
    cadenceNote: { type: String, trim: true },
    resourceId: { type: String, trim: true },
    resourceTitle: { type: String, trim: true },
    publishingOrg: { type: String, trim: true },
    sourcePublishedAt: { type: Date },
    sourceUpdatedAt: { type: Date },
    sourceFrequency: { type: String, trim: true },
    lastCheckedAt: { type: Date },
    lastSuccessfulSyncAt: { type: Date },
    lastAttemptedSyncAt: { type: Date },
    nextScheduledSyncAt: { type: Date },
    lastSyncStatus: {
      type: String,
      enum: ["idle", "running", "completed", "failed"],
      default: "idle",
    },
    lastSyncRecordCount: { type: Number, default: 0 },
    lastSyncDurationMs: { type: Number },
    totalRecordsImported: { type: Number, default: 0 },
    lastError: { type: String },
    consecutiveFailures: { type: Number, default: 0 },
    rateLimitConfig: {
      requestsPerMinute: { type: Number, default: 30 },
      dailyQuota: { type: Number },
    },
  },
  { timestamps: true },
);

export type SourceDocument = InferSchemaType<typeof sourceSchema>;

export const Source =
  mongoose.models.Source || mongoose.model("Source", sourceSchema);
