import mongoose, { Schema } from "mongoose";

const jobApplicationSchema = new Schema(
  {
    jobPositionId: {
      type: Schema.Types.ObjectId,
      ref: "JobPosition",
      required: true,
    },
    positionTitle: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: "" },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    resumeFileName: { type: String, required: true, trim: true },
    resumeFileSizeKb: { type: Number, min: 1, default: 1 },
    resumeMimeType: { type: String, trim: true, default: "" },
    resumeDataBase64: { type: String, select: false, default: "" },
    storageReference: { type: String, required: true, trim: true },
    coverNote: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["Received", "Reviewing", "Shortlisted", "Rejected"],
      default: "Received",
    },
  },
  { timestamps: true },
);

jobApplicationSchema.index({ jobPositionId: 1, createdAt: -1 });
jobApplicationSchema.index({ email: 1, createdAt: -1 });

export const JobApplication =
  mongoose.models.JobApplication ||
  mongoose.model("JobApplication", jobApplicationSchema);
