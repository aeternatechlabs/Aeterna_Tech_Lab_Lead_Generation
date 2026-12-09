import mongoose, { Schema, type InferSchemaType } from "mongoose";

const publicEnquirySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    serviceInterestedIn: { type: String, required: true, trim: true },
    budget: { type: String, trim: true },
    message: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["New", "In Review", "Contacted"],
      default: "New",
    },
  },
  { timestamps: true },
);

publicEnquirySchema.index({ status: 1, createdAt: -1 });

export type PublicEnquiryDocument = InferSchemaType<typeof publicEnquirySchema>;

export const PublicEnquiry =
  mongoose.models.PublicEnquiry ||
  mongoose.model("PublicEnquiry", publicEnquirySchema);
