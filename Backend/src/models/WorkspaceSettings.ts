import mongoose, { Schema, type InferSchemaType } from "mongoose";

const teamCalendarSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    role: { type: String, required: true },
    provider: {
      type: String,
      enum: ["Google Calendar", "Microsoft Calendar"],
      required: true,
    },
    connected: { type: Boolean, default: true },
    busySlotsByDate: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false },
);

const workspaceSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    integrationSettings: {
      googleCalendarConnected: { type: Boolean, default: true },
      microsoftCalendarConnected: { type: Boolean, default: true },
      emailConnected: { type: Boolean, default: true },
      emailProviderName: { type: String, default: "Google Workspace SMTP" },
      whatsappConnected: { type: Boolean, default: false },
      phoneProviderConnected: { type: Boolean, default: true },
      phoneProviderName: { type: String, default: "Exotel Cloud Telephony" },
    },
    teamCalendars: { type: [teamCalendarSchema], default: [] },
  },
  { timestamps: true },
);

export type WorkspaceSettingsDocument = InferSchemaType<typeof workspaceSettingsSchema>;

export const WorkspaceSettings =
  mongoose.models.WorkspaceSettings ||
  mongoose.model("WorkspaceSettings", workspaceSettingsSchema);
