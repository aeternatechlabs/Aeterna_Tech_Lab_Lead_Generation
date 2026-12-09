import mongoose, { Schema, type InferSchemaType } from "mongoose";

const suppressionEntrySchema = new Schema(
  {
    identifierType: {
      type: String,
      enum: ["email", "phone", "domain", "entity"],
      required: true,
    },
    identifierValue: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    reason: { type: String, required: true, trim: true },
    requestedAt: { type: Date, required: true, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    notes: { type: String, trim: true },
  },
  { timestamps: true },
);

suppressionEntrySchema.index(
  { identifierType: 1, identifierValue: 1 },
  { unique: true },
);

export type SuppressionEntryDocument = InferSchemaType<
  typeof suppressionEntrySchema
>;

export const SuppressionEntry =
  mongoose.models.SuppressionEntry ||
  mongoose.model("SuppressionEntry", suppressionEntrySchema);
