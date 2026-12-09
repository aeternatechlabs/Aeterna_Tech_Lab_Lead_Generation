import mongoose, { Schema } from "mongoose";

const invitationSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    role: { type: String, enum: ["admin", "superadmin"], default: "admin" },
    roleLabel: { type: String, trim: true, default: "Research Lead" },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
  },
  { timestamps: true },
);

invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const AdminInvitation =
  mongoose.models.AdminInvitation ||
  mongoose.model("AdminInvitation", invitationSchema);
