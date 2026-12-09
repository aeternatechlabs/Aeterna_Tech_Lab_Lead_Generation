import { describe, expect, it } from "vitest";
import {
  computePayloadHash,
  normalizeIndianPhone,
  normalizeOrganisationName,
  normalizeWebsiteDomain,
  validateAISHECode,
  validateCIN,
  validateGSTIN,
  validateLLPIN,
  validateUdyamNumber,
} from "../src/services/normalization.service";

describe("normalization & identifier validation", () => {
  it("normalizes Indian company names by stripping legal suffixes only for matching", () => {
    expect(
      normalizeOrganisationName("Aeterna Tech Labs Private Limited"),
    ).toBe("aeterna tech labs");
    expect(normalizeOrganisationName("VayuGrid Mobility Pvt. Ltd.")).toBe(
      "vayugrid mobility",
    );
    expect(normalizeOrganisationName("Alpha & Beta Associates LLP")).toBe(
      "alpha and beta associates",
    );
  });

  it("normalizes website hostnames cleanly", () => {
    expect(normalizeWebsiteDomain("https://www.AeternaTechLabs.com/about")).toBe(
      "aeternatechlabs.com",
    );
    expect(normalizeWebsiteDomain("aeterna.in")).toBe("aeterna.in");
    expect(normalizeWebsiteDomain("")).toBeUndefined();
  });

  it("normalizes 10-digit Indian mobile numbers to +91 format", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91-98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("123")).toBeUndefined();
  });

  it("validates CIN and LLPIN formats", () => {
    expect(validateCIN("U72900KA2020PTC131415")).toBe(true);
    expect(validateCIN("INVALID-CIN")).toBe(false);
    expect(validateLLPIN("AAA-1234")).toBe(true);
    expect(validateLLPIN("12-ABCD")).toBe(false);
  });

  it("validates GSTIN format and modulo-36 check digit", () => {
    // Valid checksum GSTIN: 27AAPFU0939F1ZV
    expect(validateGSTIN("27AAPFU0939F1ZV")).toBe(true);
    // Corrupt check digit -> fails checksum
    expect(validateGSTIN("27AAPFU0939F1Z0")).toBe(false);
    expect(validateGSTIN("NOTAGSTIN")).toBe(false);
  });

  it("validates Udyam and AISHE codes", () => {
    expect(validateUdyamNumber("UDYAM-MH-19-0001234")).toBe(true);
    expect(validateUdyamNumber("UDYAM-12-19-0001234")).toBe(false);
    expect(validateAISHECode("C-12345")).toBe(true);
    expect(validateAISHECode("U-0123")).toBe(true);
    expect(validateAISHECode("X-12345")).toBe(false);
  });

  it("computes identical SHA-256 hashes regardless of object key order", () => {
    const h1 = computePayloadHash({ a: 1, b: { y: 2, x: 3 } });
    const h2 = computePayloadHash({ b: { x: 3, y: 2 }, a: 1 });
    const h3 = computePayloadHash({ a: 1, b: { x: 3, y: 4 } });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});
