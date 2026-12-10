import mongoose, { Schema, type InferSchemaType } from "mongoose";

const contactSchema = new Schema(
  {
    entityType: {
      type: String,
      enum: ["company", "business", "college"],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    contactType: {
      type: String,
      enum: [
        "business_email",
        "business_phone",
        "landline",
        "business_general",
        "department",
        "professional_public",
      ],
      default: "business_general",
    },
    name: { type: String, trim: true },
    designation: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    source: { type: String, required: true, trim: true },
    sourceUrl: { type: String, trim: true },
    discoveredAt: { type: Date, required: true, default: Date.now },
    lastCheckedAt: { type: Date },
    lastVerifiedAt: { type: Date },
    verificationMethod: {
      type: String,
      enum: ["mx_check", "website_match", "official_registry", "manual", "none"],
      default: "none",
    },
    confidenceLevel: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    confidence: { type: Number, min: 0, max: 1, default: 0.6 },
    enrichmentStatus: {
      type: String,
      enum: ["unverified", "verified", "invalid", "unknown", "suppressed"],
      default: "unverified",
    },
    verificationDetail: {
      type: String,
      enum: [
        "discovered",
        "normalized",
        "syntax_valid",
        "domain_valid",
        "mx_valid",
        "phone_format_valid",
        "verified_by_authorized_provider",
        "invalid",
        "unverified",
      ],
      default: "discovered",
    },
    sourceProvider: { type: String, trim: true },
    providerMetadata: { type: Schema.Types.Mixed, default: null },
    department: { type: String, trim: true },
    branchEntityId: { type: Schema.Types.ObjectId },
    isPubliclyListed: { type: Boolean, default: true },
    rejectionReason: { type: String, trim: true },
    isPrimary: { type: Boolean, default: false },
  },
  { timestamps: true },
);

contactSchema.index({ entityType: 1, entityId: 1 });
contactSchema.index(
  { email: 1, entityType: 1, entityId: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string" } } },
);
contactSchema.index(
  { phone: 1, entityType: 1, entityId: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);
contactSchema.index({ phone: 1 });

export type ContactDocument = InferSchemaType<typeof contactSchema>;

export const Contact =
  mongoose.models.Contact || mongoose.model("Contact", contactSchema);
