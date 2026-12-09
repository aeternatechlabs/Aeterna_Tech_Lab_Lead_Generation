import mongoose, { Schema, type InferSchemaType } from "mongoose";

const meetingRequestSchema = new Schema(
  {
    requestCode: { type: String, required: true, unique: true, trim: true },
    visitorName: { type: String, required: true, trim: true },
    visitorEmail: { type: String, required: true, trim: true, lowercase: true },
    visitorPhone: { type: String, required: true, trim: true },
    companyName: { type: String, trim: true, default: "" },
    purpose: { type: String, required: true, trim: true },
    preferredDate: { type: String, required: true, trim: true },
    preferredTime: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, default: 45 },
    timezone: { type: String, default: "Asia/Kolkata (IST)" },
    assignedSpecialist: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: [
        "Pending",
        "Approved",
        "Rejected",
        "Reschedule Suggested",
        "Completed",
      ],
      default: "Pending",
    },
    notes: { type: String, default: "" },
    rejectionReason: { type: String },
    suggestedDate: { type: String },
    suggestedTime: { type: String },
    suggestedMessage: { type: String },
    confirmedDate: { type: String },
    confirmedTime: { type: String },
    calcomBookingUid: { type: String, trim: true },
    calcomBookingId: { type: Number },
    calcomEventTypeId: { type: Number },
    calcomMeetingUrl: { type: String, trim: true },
    calcomSyncError: { type: String, trim: true },
  },
  { timestamps: true },
);

meetingRequestSchema.index({ status: 1, createdAt: -1 });

export type MeetingRequestDocument = InferSchemaType<
  typeof meetingRequestSchema
>;

export const MeetingRequest =
  mongoose.models.MeetingRequest ||
  mongoose.model("MeetingRequest", meetingRequestSchema);
