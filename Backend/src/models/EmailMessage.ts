import mongoose, { Schema, type InferSchemaType } from "mongoose";

const emailMessageSchema = new Schema(
  {
    folder: {
      type: String,
      enum: ["inbox", "sent", "follow-ups", "failed"],
      default: "sent",
    },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    organisationName: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    dateTime: { type: String, required: true },
    deliveryStatus: {
      type: String,
      enum: ["Delivered", "Sent", "Received", "Failed", "Scheduled"],
      default: "Sent",
    },
    templateUsed: { type: String },
    followUpDate: { type: String },
    bannerRegion: { type: String, enum: ["india", "international"] },
    providerMessageId: { type: String, trim: true },
    deliveryError: { type: String, trim: true },
    source: {
      type: String,
      enum: ["public_enquiry", "public_meeting", "admin_compose"],
      default: "admin_compose",
    },
  },
  { timestamps: true },
);

emailMessageSchema.index({ folder: 1, createdAt: -1 });

export type EmailMessageDocument = InferSchemaType<typeof emailMessageSchema>;

export const EmailMessage =
  mongoose.models.EmailMessage ||
  mongoose.model("EmailMessage", emailMessageSchema);
