import mongoose, { Schema, type InferSchemaType } from "mongoose";

const meetingSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    prospectName: { type: String, required: true, trim: true },
    prospectEmail: { type: String, trim: true, lowercase: true },
    prospectPhone: { type: String, trim: true },
    organisationName: { type: String, trim: true, default: "Independent Prospect" },
    date: { type: String, required: true, trim: true },
    time: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, default: 45 },
    assignedMember: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["Upcoming", "Completed", "Cancelled"],
      default: "Upcoming",
    },
    calendarSyncStatus: {
      type: String,
      enum: ["Synced", "Pending Sync", "Not Connected", "Sync Failed"],
      default: "Pending Sync",
    },
    calcomBookingUid: { type: String, trim: true },
    calcomBookingId: { type: Number },
    calcomEventTypeId: { type: Number },
    calcomMeetingUrl: { type: String, trim: true },
    calcomSyncError: { type: String, trim: true },
    notes: { type: String, trim: true, default: "" },
    linkedRequestCode: { type: String, trim: true },
  },
  { timestamps: true },
);

meetingSchema.index({ date: 1, time: 1 });
meetingSchema.index({ status: 1, createdAt: -1 });

export type MeetingDocument = InferSchemaType<typeof meetingSchema>;

export const Meeting =
  mongoose.models.Meeting || mongoose.model("Meeting", meetingSchema);
