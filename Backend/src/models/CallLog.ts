import mongoose, { Schema, type InferSchemaType } from "mongoose";

const callLogSchema = new Schema(
  {
    contactName: { type: String, required: true, trim: true },
    organisationName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
    direction: {
      type: String,
      enum: ["Incoming", "Outgoing"],
      default: "Outgoing",
    },
    duration: { type: String, default: "0m 00s" },
    status: {
      type: String,
      enum: ["Completed", "Missed", "Voicemail", "Follow-up Required"],
      default: "Completed",
    },
    dateTime: { type: String, required: true },
    notes: { type: String, default: "" },
    followUpReminder: { type: String, default: null },
  },
  { timestamps: true },
);

callLogSchema.index({ createdAt: -1 });

export type CallLogDocument = InferSchemaType<typeof callLogSchema>;

export const CallLog =
  mongoose.models.CallLog || mongoose.model("CallLog", callLogSchema);
