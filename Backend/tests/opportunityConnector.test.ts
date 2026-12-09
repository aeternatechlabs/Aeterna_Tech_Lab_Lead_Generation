import { afterEach, describe, expect, it, vi } from "vitest";

const { connector } = vi.hoisted(() => ({ connector: {
  code: "upwork",
  name: "Upwork",
  credentialEnv: "UPWORK_API_KEY",
  integrationImplemented: false,
  credentialsVerified: true,
  permissionVerified: true,
  explicitlyEnabled: false,
  save: vi.fn(async () => undefined),
} }));

vi.mock("../src/models/OpportunityConnector", () => ({
  OpportunityConnector: {
    findOne: vi.fn(async () => connector),
    updateOne: vi.fn(async () => undefined),
    find: vi.fn(() => ({ sort: () => ({ lean: async () => [connector] }) })),
  },
}));

import { updateConnectorReadiness } from "../src/services/opportunityConnector.service";

describe("opportunity connector safety gates", () => {
  afterEach(() => { delete process.env.UPWORK_API_KEY; });

  it("refuses explicit enablement when no API adapter is implemented", async () => {
    process.env.UPWORK_API_KEY = "test-placeholder";
    await expect(updateConnectorReadiness("upwork", { explicitlyEnabled: true })).rejects.toThrow(/no approved API adapter implemented/i);
    expect(connector.save).not.toHaveBeenCalled();
  });

  it("requires credentials to exist before credentials can be verified", async () => {
    await expect(updateConnectorReadiness("upwork", { credentialsVerified: true })).rejects.toThrow(/set UPWORK_API_KEY/i);
  });

  it("requires documented provider permission before permission verification", async () => {
    await expect(updateConnectorReadiness("upwork", { permissionVerified: true })).rejects.toThrow(/permission evidence is required/i);
  });
});