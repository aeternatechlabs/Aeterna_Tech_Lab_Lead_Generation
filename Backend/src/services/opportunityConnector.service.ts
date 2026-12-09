import { OpportunityConnector } from "../models/OpportunityConnector";

export const OPPORTUNITY_CONNECTORS = [
  { code: "upwork", name: "Upwork", credentialEnv: "UPWORK_API_KEY" },
  { code: "freelancer", name: "Freelancer", credentialEnv: "FREELANCER_API_KEY" },
  { code: "linkedin", name: "LinkedIn", credentialEnv: "LINKEDIN_CLIENT_ID" },
  { code: "startup_india", name: "Startup India", credentialEnv: "STARTUP_INDIA_API_KEY" },
];

export async function seedOpportunityConnectors() {
  for (const item of OPPORTUNITY_CONNECTORS) {
    await OpportunityConnector.updateOne({ code: item.code }, { $set: { integrationImplemented: false }, $setOnInsert: { ...item, integrationImplemented: false, status: "integration_pending", credentialsVerified: false, permissionVerified: false, explicitlyEnabled: false } }, { upsert: true });
  }
}

export async function getConnectorReadiness() {
  await seedOpportunityConnectors();
  const connectors = await OpportunityConnector.find().sort({ name: 1 }).lean();
  return connectors.map((connector) => {
    const credentialPresent = Boolean(connector.credentialEnv && process.env[connector.credentialEnv]?.trim());
    let status = connector.status;
    if (!connector.integrationImplemented) status = "integration_pending";
    else if (connector.explicitlyEnabled && connector.credentialsVerified && credentialPresent && connector.permissionVerified) status = "configured";
    else if (connector.status === "error") status = "error";
    else if (!connector.permissionVerified && connector.credentialsVerified && credentialPresent) status = "permission_required";
    else if (!credentialPresent || !connector.credentialsVerified) status = "credentials_required";
    else if (!connector.permissionVerified) status = "permission_required";
    else status = "disabled";
    return { ...connector, status, credentialPresent, canCollect: connector.integrationImplemented === true && status === "configured" && connector.explicitlyEnabled };
  });
}

export async function updateConnectorReadiness(code: string, input: { credentialsVerified?: boolean; permissionVerified?: boolean; explicitlyEnabled?: boolean; permissionEvidence?: string; adminId?: string }) {
  const connector = await OpportunityConnector.findOne({ code });
  if (!connector) return null;
  if (input.explicitlyEnabled) throw new Error("This connector has no approved API adapter implemented. It cannot be enabled or collect data.");
  const credentialPresent = Boolean(connector.credentialEnv && process.env[connector.credentialEnv]?.trim());
  if (input.credentialsVerified === true && !credentialPresent) throw new Error(`Set ${connector.credentialEnv} in the backend environment before verifying credentials.`);
  if (input.permissionVerified === true && !input.permissionEvidence?.trim()) throw new Error("Permission evidence is required before provider permissions can be marked verified.");
  if (input.credentialsVerified !== undefined) connector.credentialsVerified = input.credentialsVerified;
  if (input.permissionVerified !== undefined) connector.permissionVerified = input.permissionVerified;
  if (input.permissionEvidence !== undefined) connector.permissionEvidence = input.permissionEvidence.trim().slice(0, 2000);
  if (input.permissionVerified === false) connector.permissionEvidence = undefined;
  if (input.explicitlyEnabled !== undefined) connector.explicitlyEnabled = input.explicitlyEnabled;
  if (input.explicitlyEnabled && !(connector.credentialsVerified && credentialPresent && connector.permissionVerified)) throw new Error("A connector requires verified credentials and verified permissions before it can be enabled.");
  connector.status = connector.explicitlyEnabled ? "configured" : !credentialPresent || !connector.credentialsVerified ? "credentials_required" : !connector.permissionVerified ? "permission_required" : "disabled";
  connector.updatedBy = input.adminId as never;
  connector.lastCheckedAt = new Date();
  connector.lastError = undefined;
  await connector.save();
  return connector;
}