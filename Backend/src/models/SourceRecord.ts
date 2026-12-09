import mongoose, { Schema, type InferSchemaType } from "mongoose";

const sourceRecordSchema = new Schema(
  {
    source: { type: String, required: true, trim: true },
    sourceRecordId: { type: String, required: true, trim: true },
    entityType: {
      type: String,
      enum: [
        "company",
        "business",
        "college",
        "local_business",
        "university",
        "school",
        "institution",
      ],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    payloadHash: { type: String, required: true },
    rawPayload: { type: Schema.Types.Mixed, required: true },
    sourceUpdatedAt: { type: Date },
    fetchedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

sourceRecordSchema.index({ source: 1, sourceRecordId: 1 }, { unique: true });
sourceRecordSchema.index({ entityType: 1, entityId: 1 });

export type SourceRecordDocument = InferSchemaType<typeof sourceRecordSchema>;

export const SourceRecord =
  mongoose.models.SourceRecord ||
  mongoose.model("SourceRecord", sourceRecordSchema);
