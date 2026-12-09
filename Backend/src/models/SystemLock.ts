import mongoose, { Schema } from "mongoose";

const systemLockSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },

    ownerToken: {
      type: String,
      required: true,
    },

    lockedUntil: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

export const SystemLock =
  mongoose.models.SystemLock || mongoose.model("SystemLock", systemLockSchema);
