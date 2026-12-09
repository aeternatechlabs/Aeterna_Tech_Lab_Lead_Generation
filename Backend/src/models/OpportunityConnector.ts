import mongoose, { Schema, type InferSchemaType } from "mongoose";

const opportunityConnectorSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  status: { type: String, enum: ["integration_pending", "credentials_required", "permission_required", "configured", "disabled", "error"], default: "integration_pending" },
  credentialEnv: { type: String, trim: true },
  integrationImplemented: { type: Boolean, default: false },
  credentialsVerified: { type: Boolean, default: false },
  permissionVerified: { type: Boolean, default: false },
  permissionEvidence: { type: String, trim: true, maxlength: 2000 },
  explicitlyEnabled: { type: Boolean, default: false },
  lastCheckedAt: { type: Date },
  lastError: { type: String, trim: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
}, { timestamps: true });

opportunityConnectorSchema.index({ status: 1, explicitlyEnabled: 1 });
export type OpportunityConnectorDocument = InferSchemaType<typeof opportunityConnectorSchema>;
export const OpportunityConnector = mongoose.models.OpportunityConnector || mongoose.model("OpportunityConnector", opportunityConnectorSchema);