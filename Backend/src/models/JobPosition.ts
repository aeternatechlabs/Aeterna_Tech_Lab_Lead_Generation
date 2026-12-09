import mongoose, { Schema } from "mongoose";

export type EmploymentType = "Full-time" | "Part-time" | "Internship" | "Contract";
export type WorkMode = "On-site" | "Remote" | "Hybrid";
export type JobPositionStatus = "Draft" | "Published" | "Closed";

const jobPositionSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    employmentType: {
      type: String,
      enum: ["Full-time", "Part-time", "Internship", "Contract"],
      default: "Full-time",
    },
    location: { type: String, required: true, trim: true },
    workMode: {
      type: String,
      enum: ["On-site", "Remote", "Hybrid"],
      default: "Hybrid",
    },
    vacancies: { type: Number, min: 1, default: 1 },
    experience: { type: String, trim: true, default: "" },
    salaryRange: { type: String, trim: true, default: "" },
    shortDescription: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    responsibilities: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    applicationInstructions: { type: String, trim: true, default: "" },
    applicationUrl: { type: String, trim: true, default: "" },
    applicationDeadline: { type: Date, default: null },
    status: {
      type: String,
      enum: ["Draft", "Published", "Closed"],
      default: "Draft",
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true },
);

jobPositionSchema.index({ status: 1, applicationDeadline: 1, createdAt: -1 });
jobPositionSchema.index({ department: 1, status: 1 });

export const JobPosition =
  mongoose.models.JobPosition ||
  mongoose.model("JobPosition", jobPositionSchema);
